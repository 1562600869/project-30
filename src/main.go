package main

import (
	"bufio"
	"context"
	"fmt"
	"net"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"text/tabwriter"
	"time"
)

// -----------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------

const (
	pingTimeout   = 2 * time.Second // 单次 ping 超时
	pingCount     = 1               // 每个域名发送的 ICMP 包数
	maxWorkers    = 20              // 最大并发数
	statusOnline  = "✅ 在线"
	statusOffline = "❌ 离线"
)

// -----------------------------------------------------------------------
// Data types
// -----------------------------------------------------------------------

// PingResult 保存单个域名的 ping 结果
type PingResult struct {
	Index    int           // 在文件中的行号（从 1 开始）
	Domain   string        // 目标域名
	Online   bool          // 是否在线
	RTT      time.Duration // 往返时延
	ErrorMsg string        // 错误信息
}

// -----------------------------------------------------------------------
// File I/O
// -----------------------------------------------------------------------

// readDomains 从文件读取域名列表，跳过空行和纯注释行
func readDomains(path string) ([]string, error) {
	f, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, fmt.Errorf("文件不存在: %s", path)
		}
		return nil, fmt.Errorf("无法打开文件: %w", err)
	}
	defer f.Close()

	var domains []string
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		// 跳过空行和以 # 开头的注释行
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		domains = append(domains, line)
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("读取文件失败: %w", err)
	}
	return domains, nil
}

// -----------------------------------------------------------------------
// Ping logic
// -----------------------------------------------------------------------

// reRTT 用于从 ping 输出中提取时间（毫秒）
// 兼容 Linux / macOS 的常见输出格式
var reRTT = regexp.MustCompile(`time[=<]([\d.]+)\s*ms`)

// tcpPing 通过 TCP 连接目标域名的 443/80 端口来估算延迟
// 比 ICMP ping 更快速且不依赖 root 权限
func tcpPing(domain string) (time.Duration, error) {
	ports := []string{"443", "80"}
	var bestRTT time.Duration

	for _, port := range ports {
		addr := net.JoinHostPort(domain, port)
		start := time.Now()
		conn, err := net.DialTimeout("tcp", addr, pingTimeout)
		rtt := time.Since(start)
		if err == nil {
			conn.Close()
			if bestRTT == 0 || rtt < bestRTT {
				bestRTT = rtt
			}
			// 443 成功就直接用，不必再试 80
			if port == "443" {
				return rtt, nil
			}
		}
	}
	if bestRTT > 0 {
		return bestRTT, nil
	}
	return 0, fmt.Errorf("tcp connect failed")
}

// buildPingArgs 根据操作系统构造 ping 命令参数
func buildPingArgs(domain string) []string {
	if runtime.GOOS == "windows" {
		return []string{"-n", strconv.Itoa(pingCount), "-w", "2000", domain}
	}
	// Linux / macOS
	return []string{"-c", strconv.Itoa(pingCount), "-W", "2", domain}
}

// pingDomain 对单个域名执行探测，返回 PingResult
// 策略：先 TCP 探测（快、无需权限），失败后 fallback 到系统 ping
func pingDomain(index int, domain string) PingResult {
	result := PingResult{
		Index:  index,
		Domain: domain,
		Online: false,
	}

	// ---------- 方案一：TCP 连接探测（更快、跨平台、无需 root） ----------
	if rtt, err := tcpPing(domain); err == nil {
		result.Online = true
		result.RTT = rtt
		return result
	}

	// ---------- 方案二：系统 ping 命令（fallback） ----------
	ctx, cancel := context.WithTimeout(context.Background(), pingTimeout)
	defer cancel()

	args := buildPingArgs(domain)
	cmd := exec.CommandContext(ctx, "ping", args...)

	output, err := cmd.CombinedOutput()
	outStr := string(output)

	// 即使 err != nil，也可能部分包成功，尝试解析输出
	if matches := reRTT.FindStringSubmatch(outStr); len(matches) > 1 {
		ms, parseErr := strconv.ParseFloat(matches[1], 64)
		if parseErr == nil {
			result.Online = true
			result.RTT = time.Duration(ms*1000) * time.Microsecond
			return result
		}
	}

	// 完全失败
	if err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			result.ErrorMsg = "网络超时"
		} else {
			result.ErrorMsg = "无法到达"
		}
	} else {
		result.ErrorMsg = "无法到达"
	}
	return result
}

// -----------------------------------------------------------------------
// Concurrent runner
// -----------------------------------------------------------------------

// runPings 并发 ping 所有域名，使用信号量控制并发度
func runPings(domains []string) []PingResult {
	results := make([]PingResult, len(domains))
	sem := make(chan struct{}, maxWorkers) // 并发信号量
	var wg sync.WaitGroup

	for i, d := range domains {
		wg.Add(1)
		go func(idx int, domain string) {
			defer wg.Done()
			sem <- struct{}{}        // 获取信号量
			defer func() { <-sem }() // 释放信号量
			results[idx] = pingDomain(idx+1, domain)
		}(i, d)
	}
	wg.Wait()
	return results
}

// -----------------------------------------------------------------------
// Output
// -----------------------------------------------------------------------

// printTable 将结果以表格形式打印到标准输出
func printTable(results []PingResult) {
	// 按文件顺序排序（已经是有序的，但确保安全）
	sort.Slice(results, func(i, j int) bool {
		return results[i].Index < results[j].Index
	})

	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)

	// 表头
	fmt.Fprintln(w, "序号\t域名\t状态\t响应时间\t备注")
	fmt.Fprintln(w, "----\t----\t----\t--------\t----")

	onlineCount := 0
	for _, r := range results {
		status := statusOffline
		rttStr := "-"
		note := r.ErrorMsg

		if r.Online {
			status = statusOnline
			rttStr = fmt.Sprintf("%.2f ms", float64(r.RTT)/float64(time.Millisecond))
			onlineCount++
		}
		fmt.Fprintf(w, "%d\t%s\t%s\t%s\t%s\n", r.Index, r.Domain, status, rttStr, note)
	}

	w.Flush()

	// 汇总统计
	total := len(results)
	offlineCount := total - onlineCount
	fmt.Printf("\n共 %d 个域名  |  在线: %d  |  离线: %d\n", total, onlineCount, offlineCount)
}

// -----------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "用法: ping-monitor <域名列表文件>")
		fmt.Fprintln(os.Stderr, "  文件每行一个域名，空行和 # 开头的注释行将被跳过")
		os.Exit(1)
	}

	filePath := os.Args[1]

	fmt.Printf("📂 正在读取域名列表: %s\n", filePath)
	domains, err := readDomains(filePath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "❌ 错误: %v\n", err)
		os.Exit(1)
	}

	if len(domains) == 0 {
		fmt.Fprintln(os.Stderr, "⚠️  文件中没有有效域名")
		os.Exit(0)
	}

	fmt.Printf("🚀 开始并发 ping %d 个域名（超时: %v）...\n\n", len(domains), pingTimeout)

	results := runPings(domains)
	printTable(results)
}

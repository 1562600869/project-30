package main

import (
	"bufio"
	"fmt"
	"os"
	"os/exec"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"
)

type PingResult struct {
	Host   string
	Online bool
	RTT    string
	Error  string
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintf(os.Stderr, "Usage: ping-monitor <domains-file>\n")
		os.Exit(1)
	}

	filename := os.Args[1]

	hosts, err := readHosts(filename)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}

	if len(hosts) == 0 {
		fmt.Fprintf(os.Stderr, "Error: no valid domains found in %s\n", filename)
		os.Exit(1)
	}

	results := pingAll(hosts)
	printTable(results)
}

func readHosts(filename string) ([]string, error) {
	file, err := os.Open(filename)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, fmt.Errorf("file not found: %s", filename)
		}
		return nil, fmt.Errorf("cannot open file: %v", err)
	}
	defer file.Close()

	var hosts []string
	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		hosts = append(hosts, line)
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("error reading file: %v", err)
	}
	return hosts, nil
}

func pingHost(host string) PingResult {
	var args []string
	if runtime.GOOS == "darwin" {
		args = []string{"-c", "1", "-t", "2", host}
	} else {
		args = []string{"-c", "1", "-W", "2", host}
	}

	start := time.Now()
	cmd := exec.Command("ping", args...)
	output, err := cmd.CombinedOutput()
	elapsed := time.Since(start)

	if err != nil {
		if elapsed >= 2*time.Second {
			return PingResult{Host: host, Online: false, Error: "timeout"}
		}
		return PingResult{Host: host, Online: false, Error: parseError(string(output))}
	}

	rtt := parseRTT(string(output))
	if rtt == "" {
		rtt = elapsed.Round(time.Microsecond).String()
	}
	return PingResult{Host: host, Online: true, RTT: rtt}
}

var rttRegex = regexp.MustCompile(`time[=<]\s*([\d.]+)\s*ms`)

func parseRTT(output string) string {
	matches := rttRegex.FindStringSubmatch(output)
	if len(matches) >= 2 {
		return matches[1] + " ms"
	}
	return ""
}

func parseError(output string) string {
	lower := strings.ToLower(output)
	switch {
	case strings.Contains(lower, "unknown host") || strings.Contains(lower, "name or service not known") || strings.Contains(lower, "cannot resolve"):
		return "DNS resolve failed"
	case strings.Contains(lower, "request timeout") || strings.Contains(lower, "100% packet loss") || strings.Contains(lower, "100.0% packet loss"):
		return "timeout"
	case strings.Contains(lower, "network is unreachable"):
		return "network unreachable"
	default:
		first := strings.SplitN(strings.TrimSpace(output), "\n", 2)[0]
		if len(first) > 50 {
			first = first[:50] + "..."
		}
		if first == "" {
			return "ping failed"
		}
		return first
	}
}

func pingAll(hosts []string) []PingResult {
	results := make([]PingResult, len(hosts))
	var wg sync.WaitGroup

	for i, host := range hosts {
		wg.Add(1)
		go func(idx int, h string) {
			defer wg.Done()
			results[idx] = pingHost(h)
		}(i, host)
	}

	wg.Wait()
	return results
}

func printTable(results []PingResult) {
	maxHostLen := len("HOST")
	for _, r := range results {
		if len(r.Host) > maxHostLen {
			maxHostLen = len(r.Host)
		}
	}

	divider := strings.Repeat("-", maxHostLen+42)
	headerFmt := fmt.Sprintf("%%-%ds | %%-8s | %%-12s | %%s\n", maxHostLen)
	rowFmt := fmt.Sprintf("%%-%ds | %%-8s | %%-12s | %%s\n", maxHostLen)

	fmt.Println(divider)
	fmt.Printf(headerFmt, "HOST", "STATUS", "RTT", "NOTE")
	fmt.Println(divider)

	for _, r := range results {
		status := "OFFLINE"
		rtt := "-"
		note := r.Error

		if r.Online {
			status = "ONLINE"
			rtt = r.RTT
			note = ""
		}

		fmt.Printf(rowFmt, r.Host, status, rtt, note)
	}

	fmt.Println(divider)

	online := 0
	for _, r := range results {
		if r.Online {
			online++
		}
	}
	fmt.Printf("Total: %d hosts, %d online, %d offline\n", len(results), online, len(results)-online)
}

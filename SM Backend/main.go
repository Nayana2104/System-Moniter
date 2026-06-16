package main

import (
	"database/sql"
	"log"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	_ "modernc.org/sqlite"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/host"
	"github.com/shirou/gopsutil/v4/mem"
)

type StaticInfo struct {
	Hostname      string `json:"hostname"`
	OS            string `json:"os"`
	Platform      string `json:"platform"`
	MemoryTotalGB uint64 `json:"memory_total_gb"`
	DiskTotalGB   uint64 `json:"disk_total_gb"`
}

type DynamicInfo struct {
	Time            string  `json:"time"`
	Uptime          uint64  `json:"uptime_seconds"`
	CPUUsage        float64 `json:"cpu_usage_percent"`
	MemoryUsedPct   float64 `json:"memory_used_percent"`
	DiskUsedPercent float64 `json:"disk_used_percent"`
}

type HistoryPoint struct {
	Time            string  `json:"time"`
	CPUUsage        float64 `json:"cpu_usage_percent"`
	MemoryUsedPct   float64 `json:"memory_used_percent"`
	DiskUsedPercent float64 `json:"disk_used_percent"`
	Uptime          uint64  `json:"uptime_seconds"`
}

var (
	db             *sql.DB
	dynamicHistory []DynamicInfo
	historyMutex   sync.RWMutex
)

func initDB() {
	var err error

	db, err = sql.Open("sqlite", "./metrics.db")
	if err != nil {
		log.Fatal(err)
	}

	createTable := `
	CREATE TABLE IF NOT EXISTS metrics (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		cpu_usage REAL,
		memory_used_percent REAL,
		disk_used_percent REAL,
		uptime_seconds INTEGER
	);`

	_, err = db.Exec(createTable)
	if err != nil {
		log.Fatal(err)
	}

	_, err = db.Exec(`
		DELETE FROM metrics
		WHERE recorded_at < datetime('now', '-3 months')
	`)
	if err != nil {
		log.Println("cleanup error:", err)
	}
}

func insertMetric(info DynamicInfo, recordedAt time.Time) {
	_, err := db.Exec(
		`INSERT INTO metrics
		(recorded_at, cpu_usage, memory_used_percent, disk_used_percent, uptime_seconds)
		VALUES (?, ?, ?, ?, ?)`,
		recordedAt.Format("2006-01-02 15:04:05"),
		info.CPUUsage,
		info.MemoryUsedPct,
		info.DiskUsedPercent,
		info.Uptime,
	)

	if err != nil {
		log.Println("insert error:", err)
	}
}

func collectMetric() {
	cpuPercent, err := cpu.Percent(0, false)
	if err != nil || len(cpuPercent) == 0 {
		return
	}

	vmStat, err := mem.VirtualMemory()
	if err != nil {
		return
	}

	diskStat, err := disk.Usage("/")
	if err != nil {
		return
	}

	hostStat, err := host.Info()
	if err != nil {
		return
	}

	now := time.Now()

	info := DynamicInfo{
		Time:            now.Format("2006-01-02 15:04:05"),
		Uptime:          hostStat.Uptime,
		CPUUsage:        cpuPercent[0],
		MemoryUsedPct:   vmStat.UsedPercent,
		DiskUsedPercent: diskStat.UsedPercent,
	}

	historyMutex.Lock()

	dynamicHistory = append(dynamicHistory, info)

	if len(dynamicHistory) > 10 {
		dynamicHistory = dynamicHistory[1:]
	}

	historyMutex.Unlock()

	insertMetric(info, now)
}

func collectDynamicData() {
	collectMetric()

	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()

	for range ticker.C {
		collectMetric()
	}
}

func getStaticInfo(c *gin.Context) {
	hostStat, err := host.Info()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	vmStat, err := mem.VirtualMemory()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	diskStat, err := disk.Usage("/")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	info := StaticInfo{
		Hostname:      hostStat.Hostname,
		OS:            hostStat.OS,
		Platform:      hostStat.Platform,
		MemoryTotalGB: vmStat.Total / (1024 * 1024 * 1024),
		DiskTotalGB:   diskStat.Total / (1024 * 1024 * 1024),
	}

	c.JSON(http.StatusOK, info)
}

func getDynamicHistory(c *gin.Context) {
	historyMutex.RLock()

	result := make([]DynamicInfo, len(dynamicHistory))
	copy(result, dynamicHistory)

	historyMutex.RUnlock()

	c.JSON(http.StatusOK, result)
}

func getHistoricalData(c *gin.Context) {
	period := c.Query("period")
	valueStr := c.Query("value")

	value, err := strconv.Atoi(valueStr)
	if err != nil || value <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "invalid value, must be a positive integer",
		})
		return
	}

	var since string
	var groupFormat string

	switch period {

	case "seconds":
		if value > 300 {
			value = 300
		}
		since = "-" + strconv.Itoa(value) + " seconds"
		groupFormat = "strftime('%Y-%m-%d %H:%M:%S', recorded_at)"

	case "minutes":
		if value > 60 {
			value = 60
		}
		since = "-" + strconv.Itoa(value) + " minutes"
		groupFormat = "strftime('%Y-%m-%d %H:%M', recorded_at)"

	case "hours":
		if value > 24 {
			value = 24
		}
		since = "-" + strconv.Itoa(value) + " hours"
		groupFormat = "strftime('%Y-%m-%d %H:%M', recorded_at)"

	case "days":
		if value > 30 {
			value = 30
		}
		since = "-" + strconv.Itoa(value) + " days"
		groupFormat = "strftime('%Y-%m-%d %H', recorded_at)"

	case "months":
		if value > 3 {
			value = 3
		}
		since = "-" + strconv.Itoa(value) + " months"
		groupFormat = "strftime('%Y-%m-%d', recorded_at)"

	default:
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "invalid period, valid values: seconds, minutes, hours, days, months",
		})
		return
	}

	query := `
		SELECT
			` + groupFormat + ` AS bucket,
			AVG(cpu_usage),
			AVG(memory_used_percent),
			AVG(disk_used_percent),
			MAX(uptime_seconds)
		FROM metrics
		WHERE recorded_at >= datetime('now', ?)
		GROUP BY bucket
		ORDER BY bucket ASC
	`

	rows, err := db.Query(query, since)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}
	defer rows.Close()

	var results []HistoryPoint

	for rows.Next() {
		var bucket string
		var cpuAvg float64
		var memAvg float64
		var diskAvg float64
		var uptime uint64

		err := rows.Scan(
			&bucket,
			&cpuAvg,
			&memAvg,
			&diskAvg,
			&uptime,
		)

		if err != nil {
			log.Println("scan error:", err)
			continue
		}

		results = append(results, HistoryPoint{
			Time:            bucket,
			CPUUsage:        cpuAvg,
			MemoryUsedPct:   memAvg,
			DiskUsedPercent: diskAvg,
			Uptime:          uptime,
		})
	}

	if results == nil {
		results = []HistoryPoint{}
	}

	c.JSON(http.StatusOK, results)
}

func main() {
	initDB()
	defer db.Close()

	go collectDynamicData()

	router := gin.Default()

	router.Use(cors.Default())

	router.GET("/static-info", getStaticInfo)
	router.GET("/dynamic-history", getDynamicHistory)
	router.GET("/historical-data", getHistoricalData)

	log.Println("Server running on :8080")

	if err := router.Run(":8080"); err != nil {
		log.Fatal(err)
	}
}
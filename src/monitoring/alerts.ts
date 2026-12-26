
export interface Alert {
  level: "WARNING" | "CRITICAL";
  message: string;
  timestamp: string;
}

const alerts: Alert[] = [];

export function checkSystemAlerts() {
  const memory = process.memoryUsage();
  const heapUsedMB = memory.heapUsed / 1024 / 1024;
  const rssMB = memory.rss / 1024 / 1024;

  if (heapUsedMB > 300) {
    addAlert("CRITICAL", `High Heap Memory: ${heapUsedMB.toFixed(2)} MB`);
  } else if (heapUsedMB > 200) {
    addAlert("WARNING", `Heap Memory Warning: ${heapUsedMB.toFixed(2)} MB`);
  }

  if (rssMB > 500) {
    addAlert("CRITICAL", `High RAM Usage: ${rssMB.toFixed(2)} MB`);
  }

  return alerts;
}

function addAlert(level: Alert["level"], message: string) {
  const alert: Alert = {
    level,
    message,
    timestamp: new Date().toISOString(),
  };

  alerts.push(alert);

  console.log(`[AI OPS ${level}] ${message}`);
}

export function getSystemAlerts() {
  return alerts;
}

// index.js
const express = require("express");
const cors = require("cors");
const dayjs = require("dayjs");

const app = express();
app.use(cors());
app.use(express.json());

// Helper: validate a task
function validateTask(task) {
  const errors = [];
  if (!task.title || typeof task.title !== "string") {
    errors.push("Invalid or missing title");
  }
  if (!task.due_date || !dayjs(task.due_date).isValid()) {
    errors.push("Invalid or missing due_date");
  }
  if (
    task.estimated_hours == null ||
    typeof task.estimated_hours !== "number" ||
    task.estimated_hours <= 0
  ) {
    errors.push("Invalid or missing estimated_hours");
  }
  if (
    task.importance == null ||
    typeof task.importance !== "number" ||
    task.importance < 1 ||
    task.importance > 10
  ) {
    errors.push("Invalid or missing importance (1-10)");
  }
  if (!Array.isArray(task.dependencies)) {
    errors.push("dependencies must be an array");
  }
  return errors;
}

// Helper: detect circular dependencies using DFS
function hasCircularDependency(tasks) {
  const idMap = new Map();
  tasks.forEach((t) => {
    if (t.id != null) {
      idMap.set(t.id, t);
    }
  });

  const visiting = new Set();
  const visited = new Set();

  function dfs(task) {
    if (!task || task.id == null) return false;
    if (visiting.has(task.id)) return true;
    if (visited.has(task.id)) return false;

    visiting.add(task.id);
    for (const depId of task.dependencies || []) {
      const depTask = idMap.get(depId);
      if (dfs(depTask)) return true;
    }
    visiting.delete(task.id);
    visited.add(task.id);
    return false;
  }

  for (const t of tasks) {
    if (dfs(t)) return true;
  }
  return false;
}

// Calculate urgency score: higher if due soon or overdue
function computeUrgencyScore(due_date) {
  const now = dayjs();
  const due = dayjs(due_date);
  const diffDays = due.diff(now, "day"); // can be negative

  if (diffDays < 0) {
    // Overdue: very high urgency, scaled
    return 100 + Math.min(30, Math.abs(diffDays));
  }
  if (diffDays === 0) return 90;
  if (diffDays <= 2) return 80;
  if (diffDays <= 7) return 60;
  if (diffDays <= 30) return 40;
  return 20;
}

// Effort score: small tasks get higher score
function computeEffortScore(estimated_hours) {
  if (estimated_hours <= 1) return 50;
  if (estimated_hours <= 3) return 40;
  if (estimated_hours <= 6) return 25;
  return 10;
}

// Dependency influence: tasks that unblock more tasks get a boost
function computeDependencyImpact(task, tasks) {
  if (task.id == null) return 0;
  let count = 0;
  tasks.forEach((t) => {
    if (Array.isArray(t.dependencies) && t.dependencies.includes(task.id)) {
      count += 1;
    }
  });
  return count * 15; // each dependent task adds 15 points
}

// Strategy scoring
function computeScore(task, tasks, strategy = "smart-balance") {
  const urgency = computeUrgencyScore(task.due_date);
  const importance = task.importance; // 1-10
  const effortScore = computeEffortScore(task.estimated_hours);
  const depImpact = computeDependencyImpact(task, tasks);

  if (strategy === "fastest-wins") {
    return effortScore * 3 + urgency * 0.5 + importance * 0.5 + depImpact * 0.5;
  }

  if (strategy === "high-impact") {
    return importance * 10 + urgency * 1 + depImpact * 2 - task.estimated_hours;
  }

  if (strategy === "deadline-driven") {
    return urgency * 5 + importance * 2 + depImpact * 1 - task.estimated_hours;
  }

  // smart-balance (default): balanced weights
  return (
    urgency * 3 + // deadlines matter
    importance * 6 + // importance slightly dominant
    effortScore * 2 + // quick wins
    depImpact * 3 - // blockers boosted
    task.estimated_hours // penalize very long tasks slightly
  );
}

// Explanation generator
function explainTask(task, tasks, strategy) {
  const parts = [];

  const urgency = computeUrgencyScore(task.due_date);
  const daysDiff = dayjs(task.due_date).diff(dayjs(), "day");
  if (daysDiff < 0) {
    parts.push(`Overdue by ${Math.abs(daysDiff)} day(s), making it very urgent.`);
  } else if (daysDiff === 0) {
    parts.push("Due today, so it is highly time-sensitive.");
  } else if (daysDiff <= 2) {
    parts.push(`Due in ${daysDiff} day(s), giving it high urgency.`);
  } else if (daysDiff <= 7) {
    parts.push(`Due within a week, contributing moderate urgency.`);
  } else {
    parts.push("Due later, so urgency is lower compared to other tasks.");
  }

  parts.push(`User-rated importance is ${task.importance} on a 1–10 scale.`);

  if (task.estimated_hours <= 2) {
    parts.push("Low estimated effort makes this a quick win.");
  } else if (task.estimated_hours <= 5) {
    parts.push("Moderate effort required.");
  } else {
    parts.push("High effort required, which slightly lowers its score.");
  }

  const depImpact = computeDependencyImpact(task, tasks);
  if (depImpact > 0) {
    parts.push(
      `This task unlocks ${depImpact / 15} other task(s), increasing its priority.`
    );
  } else {
    parts.push("It does not directly block other tasks.");
  }

  if (strategy === "fastest-wins") {
    parts.push("Current strategy favors low-effort tasks.");
  } else if (strategy === "high-impact") {
    parts.push("Current strategy favors high-importance tasks.");
  } else if (strategy === "deadline-driven") {
    parts.push("Current strategy focuses mainly on near deadlines.");
  } else {
    parts.push(
      "Current strategy balances urgency, importance, effort, and dependencies."
    );
  }

  return parts.join(" ");
}

// POST /api/tasks/analyze
app.post("/api/tasks/analyze", (req, res) => {
  const { tasks, strategy } = req.body;

  if (!Array.isArray(tasks)) {
    return res.status(400).json({ error: "tasks must be an array" });
  }

  const validTasks = [];
  const invalidTasks = [];

  tasks.forEach((task, idx) => {
    const errors = validateTask(task);
    if (errors.length > 0) {
      invalidTasks.push({ index: idx, errors });
    } else {
      validTasks.push(task);
    }
  });

  // Check for circular dependencies
  const hasCycle = hasCircularDependency(validTasks);
  if (hasCycle) {
    return res.status(400).json({
      error: "Circular dependency detected in tasks.",
    });
  }

  const strategyKey = strategy || "smart-balance";

  const scoredTasks = validTasks.map((t) => {
    const score = computeScore(t, validTasks, strategyKey);
    const explanation = explainTask(t, validTasks, strategyKey);
    return { ...t, score, explanation };
  });

  scoredTasks.sort((a, b) => b.score - a.score);

  res.json({
    strategy: strategyKey,
    tasks: scoredTasks,
    invalid: invalidTasks,
  });
});

// GET /api/tasks/suggest
// For simplicity, this just returns mock data in-memory or requires tasks in query in real use.
// For this assignment, accept tasks via query param as JSON for demo.
app.get("/api/tasks/suggest", (req, res) => {
  // In a real app, tasks would come from DB/user session.
  // Here, accept ?tasks=<encoded JSON>
  const raw = req.query.tasks;
  if (!raw) {
    return res.status(400).json({
      error:
        "Provide tasks as URL-encoded JSON in 'tasks' query param for this demo.",
    });
  }

  let tasks;
  try {
    tasks = JSON.parse(raw);
  } catch (e) {
    return res.status(400).json({ error: "Invalid JSON in tasks param" });
  }

  if (!Array.isArray(tasks)) {
    return res.status(400).json({ error: "tasks must be an array" });
  }

  const strategyKey = "smart-balance";
  const validTasks = [];
  tasks.forEach((task) => {
    const errors = validateTask(task);
    if (errors.length === 0) validTasks.push(task);
  });

  const hasCycle = hasCircularDependency(validTasks);
  if (hasCycle) {
    return res.status(400).json({
      error: "Circular dependency detected in tasks.",
    });
  }

  const scored = validTasks.map((t) => {
    const score = computeScore(t, validTasks, strategyKey);
    const explanation = explainTask(t, validTasks, strategyKey);
    return { ...t, score, explanation };
  });

  scored.sort((a, b) => b.score - a.score);

  res.json({
    strategy: strategyKey,
    tasks: scored.slice(0, 3),
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Smart Task Analyzer API running on port ${PORT}`);
});

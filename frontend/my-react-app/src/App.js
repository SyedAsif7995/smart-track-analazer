// src/App.js
import { useState } from "react";
import "./App.css";

const API_BASE = "http://localhost:4000";

const defaultTask = {
  id: "",
  title: "",
  due_date: "",
  estimated_hours: "",
  importance: "",
  dependencies: "",
};

const strategyOptions = [
  { value: "smart-balance", label: "Smart Balance" },
  { value: "fastest-wins", label: "Fastest Wins" },
  { value: "high-impact", label: "High Impact" },
  { value: "deadline-driven", label: "Deadline Driven" },
];

function App() {
  const [taskForm, setTaskForm] = useState(defaultTask);
  const [tasks, setTasks] = useState([]);
  const [bulkJson, setBulkJson] = useState("");
  const [strategy, setStrategy] = useState("smart-balance");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setTaskForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const addTask = () => {
    setErrorMsg("");
    // Basic validation
    if (!taskForm.title || !taskForm.due_date) {
      setErrorMsg("Title and due date are required for individual tasks.");
      return;
    }
    if (!taskForm.estimated_hours || !taskForm.importance) {
      setErrorMsg("Estimated hours and importance are required.");
      return;
    }

    const newTask = {
      id: taskForm.id ? taskForm.id : `${Date.now()}-${tasks.length}`,
      title: taskForm.title,
      due_date: taskForm.due_date,
      estimated_hours: Number(taskForm.estimated_hours),
      importance: Number(taskForm.importance),
      dependencies: taskForm.dependencies
        ? taskForm.dependencies.split(",").map((d) => d.trim())
        : [],
    };

    setTasks((prev) => [...prev, newTask]);
    setTaskForm(defaultTask);
  };

  const loadBulkJson = () => {
    setErrorMsg("");
    if (!bulkJson.trim()) {
      setErrorMsg("Please paste a JSON array of tasks.");
      return;
    }
    try {
      const parsed = JSON.parse(bulkJson);
      if (!Array.isArray(parsed)) {
        setErrorMsg("Bulk JSON must be an array of task objects.");
        return;
      }
      setTasks(parsed);
    } catch (e) {
      setErrorMsg("Invalid JSON format.");
    }
  };

  const handleAnalyze = async () => {
    setErrorMsg("");
    setResult(null);
    if (!tasks.length) {
      setErrorMsg("Add at least one task before analyzing.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/tasks/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks, strategy }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Error analyzing tasks.");
      } else {
        setResult(data);
      }
    } catch (err) {
      setErrorMsg("Network error while calling API.");
    } finally {
      setLoading(false);
    }
  };

  const priorityColor = (score) => {
    if (score >= 250) return "high";
    if (score >= 150) return "medium";
    return "low";
  };

  return (
    <div className="App">
      <h1>Smart Task Analyzer</h1>

      <section className="section">
        <h2>Input Tasks</h2>
        <div className="form-grid">
          <div className="form-column">
            <h3>Add Individual Task</h3>
            <label>
              ID (optional, used for dependencies)
              <input
                type="text"
                name="id"
                value={taskForm.id}
                onChange={handleInputChange}
                placeholder="e.g. T1"
              />
            </label>
            <label>
              Title
              <input
                type="text"
                name="title"
                value={taskForm.title}
                onChange={handleInputChange}
                placeholder="Fix login bug"
              />
            </label>
            <label>
              Due Date
              <input
                type="date"
                name="due_date"
                value={taskForm.due_date}
                onChange={handleInputChange}
              />
            </label>
            <label>
              Estimated Hours
              <input
                type="number"
                name="estimated_hours"
                value={taskForm.estimated_hours}
                onChange={handleInputChange}
                min="0.1"
                step="0.1"
              />
            </label>
            <label>
              Importance (1-10)
              <input
                type="number"
                name="importance"
                value={taskForm.importance}
                onChange={handleInputChange}
                min="1"
                max="10"
              />
            </label>
            <label>
              Dependencies (comma-separated IDs)
              <input
                type="text"
                name="dependencies"
                value={taskForm.dependencies}
                onChange={handleInputChange}
                placeholder="e.g. T1,T2"
              />
            </label>
            <button onClick={addTask}>Add Task</button>
          </div>

          <div className="form-column">
            <h3>Bulk JSON Input</h3>
            <textarea
              rows="12"
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              placeholder='[{"id":"T1","title":"Fix bug","due_date":"2025-11-30","estimated_hours":3,"importance":8,"dependencies":[]}]'
            />
            <button onClick={loadBulkJson}>Load JSON as Tasks</button>
          </div>
        </div>

        <div className="strategy-row">
          <label>
            Sorting Strategy:
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
            >
              {strategyOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <button onClick={handleAnalyze} disabled={loading}>
            {loading ? "Analyzing..." : "Analyze Tasks"}
          </button>
        </div>

        {errorMsg && <div className="error">{errorMsg}</div>}
      </section>

      <section className="section">
        <h2>Current Tasks</h2>
        {tasks.length === 0 && <p>No tasks added yet.</p>}
        {tasks.length > 0 && (
          <ul className="task-list">
            {tasks.map((t) => (
              <li key={t.id || t.title}>
                <strong>{t.title}</strong> (ID: {t.id || "auto"})
                <div>
                  Due: {t.due_date} | Hours: {t.estimated_hours} | Importance:{" "}
                  {t.importance}
                </div>
                <div>Dependencies: {(t.dependencies || []).join(", ") || "None"}</div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <h2>Analysis Result</h2>
        {!result && <p>Run "Analyze Tasks" to see prioritized tasks.</p>}
        {result && (
          <>
            <p>
              Strategy used:{" "}
              {
                strategyOptions.find((opt) => opt.value === result.strategy)
                  ?.label
              }
            </p>
            {result.invalid && result.invalid.length > 0 && (
              <div className="warning">
                Some tasks were invalid and skipped. Check your input.
              </div>
            )}
            <div className="result-grid">
              {result.tasks.map((t) => (
                <div
                  key={t.id || t.title}
                  className={`task-card ${priorityColor(t.score)}`}
                >
                  <div className="task-header">
                    <h3>{t.title}</h3>
                    <span className="score">Score: {Math.round(t.score)}</span>
                  </div>
                  <div className="task-meta">
                    <span>Due: {t.due_date}</span>
                    <span>Hours: {t.estimated_hours}</span>
                    <span>Importance: {t.importance}</span>
                    <span>
                      Dependencies:{" "}
                      {(t.dependencies || []).join(", ") || "None"}
                    </span>
                  </div>
                  <p className="explanation">{t.explanation}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default App;

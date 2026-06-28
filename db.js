const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'tasks.json');

// Ensure data directory and file exist
function init() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, '[]', 'utf-8');
  }
}

// Read all tasks from file
function readTasks() {
  init();
  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  return JSON.parse(raw);
}

// Write all tasks to file
function writeTasks(tasks) {
  init();
  fs.writeFileSync(DB_FILE, JSON.stringify(tasks, null, 2), 'utf-8');
}

// Get all tasks, newest first
function getAllTasks() {
  const tasks = readTasks();
  return tasks.sort((a, b) => b.id - a.id);
}

// Create a new task
function createTask(title) {
  const tasks = readTasks();
  const maxId = tasks.length > 0 ? Math.max(...tasks.map(t => t.id)) : 0;
  const task = {
    id: maxId + 1,
    title: title.trim(),
    completed: 0,
    created_at: new Date().toLocaleString('zh-CN', { hour12: false })
  };
  tasks.push(task);
  writeTasks(tasks);
  return task;
}

// Update task completed status
function updateTask(id, completed) {
  const tasks = readTasks();
  const task = tasks.find(t => t.id === id);
  if (!task) return null;
  task.completed = completed;
  writeTasks(tasks);
  return task;
}

// Delete a task
function deleteTask(id) {
  const tasks = readTasks();
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) return false;
  tasks.splice(index, 1);
  writeTasks(tasks);
  return true;
}

module.exports = { getAllTasks, createTask, updateTask, deleteTask };

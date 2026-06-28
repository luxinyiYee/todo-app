/**
 * Todo App — 前端应用逻辑
 * ===========================
 * 本文件实现了待办事项应用的全部前端功能，包括：
 *   - 从服务端获取任务列表并渲染
 *   - 添加新任务
 *   - 切换任务完成状态
 *   - 删除任务
 *   - XSS 防护
 * 架构特点：所有数据由服务端 API 统一管理（/api/tasks），前端只负责展示与用户交互，
 *         每次写操作后都重新拉取全量数据，保持前端与后端状态一致。
 */

// ============================================================================
// 1. DOM 元素引用
// ============================================================================
// 缓存常用 DOM 节点的引用，避免每次需要时都去 document 上查询
const form = document.getElementById('add-form');      // 添加任务的表单
const input = document.getElementById('task-input');    // 任务标题输入框
const taskList = document.getElementById('task-list');  // 任务列表容器 <ul>
const counter = document.getElementById('counter');     // 底部统计信息栏

// ============================================================================
// 2. 数据获取 —— 从服务端拉取所有任务
// ============================================================================

/**
 * 向服务端 GET /api/tasks 获取全部任务，拿到数据后交给 render() 渲染。
 *
 * 每次增/删/改操作完成后都会调用此函数，以「全量刷新」的方式保证界面与数据库一致。
 * 这种设计简单可靠，避免了前端自己维护本地状态的同步问题。
 *
 * @async
 */
async function fetchTasks() {
  try {
    // 发起 GET 请求到后端 API
    const res = await fetch('/api/tasks');

    // 如果 HTTP 状态码不是 2xx，抛出错误进入 catch 分支
    if (!res.ok) throw new Error('Failed to fetch');

    // 解析响应体中的 JSON 数组，每个元素形如 { id, title, completed }
    const tasks = await res.json();

    // 将任务数据交给渲染函数，更新页面 DOM
    render(tasks);
  } catch (err) {
    // 网络异常或服务端错误时，仅打印日志，不中断页面现有功能
    console.error('fetchTasks error:', err);
  }
}

// ============================================================================
// 3. 渲染 —— 将任务数组转换为 DOM 并显示
// ============================================================================

/**
 * 根据任务数组重新渲染整个任务列表。
 * 先清空列表，再遍历 tasks 逐条创建 <li>。同时更新底部的统计计数器。
 *
 * 注意：对用户输入的 title 做了 HTML 转义（escapeHtml），防止 XSS 攻击。
 *
 * @param {Array} tasks — 任务对象数组，每个元素包含 { id, title, completed }
 */
function render(tasks) {
  // 清空列表容器（每次全量重绘）
  taskList.innerHTML = '';

  // ----- 空列表状态 -----
  if (tasks.length === 0) {
    // 创建一条提示信息，告知用户暂无任务
    const li = document.createElement('li');
    li.className = 'task-empty';                           // 应用空状态样式
    li.textContent = '暂无任务，添加一个吧 ✍️';              // 使用 textContent（不是 innerHTML）直接设置纯文本
    taskList.appendChild(li);

    // 底部计数器同步显示空状态
    counter.textContent = '暂无任务';
    return;  // 尽早返回，避免后续空数组的遍历逻辑
  }

  // ----- 正常渲染：逐条构建 <li> 并插入列表 -----
  tasks.forEach(task => {
    const li = document.createElement('li');

    // 已完成的任务添加 'completed' CSS 类，用于显示删除线等样式
    if (task.completed) li.className = 'completed';

    // 使用 innerHTML 一次性注入子元素（复选框 + 标题 + 删除按钮）
    // 通过 data-action 自定义属性标记操作类型，配合事件委托实现交互
    // 通过 data-id 记录任务 ID，便于后续找到对应数据库记录
    li.innerHTML = `
      <input type="checkbox"
             data-action="toggle"
             data-id="${task.id}"
             ${task.completed ? 'checked' : ''}>

      <span class="task-title">${escapeHtml(task.title)}</span>

      <button class="delete-btn"
              data-action="delete"
              data-id="${task.id}"
              title="删除">×</button>
    `;

    taskList.appendChild(li);
  });

  // ----- 更新底部计数器 -----
  // 统计未完成任务数量
  const remaining = tasks.filter(t => !t.completed).length;

  if (remaining === 0) {
    // 全部完成状态 — 给用户一个庆祝提示
    counter.textContent = `共 ${tasks.length} 项，全部完成 🎉`;
  } else {
    // 正常状态 — 显示剩余 / 总数
    counter.textContent = `剩余 ${remaining} 项 / 共 ${tasks.length} 项`;
  }
}

// ============================================================================
// 4. 安全工具 —— HTML 转义（防 XSS）
// ============================================================================

/**
 * 对用户输入的字符串进行 HTML 转义，防止跨站脚本攻击（XSS）。
 *
 * 原理：将字符串写入一个临时 div 的 textContent 属性，浏览器会自动将特殊字符
 * （如 < > & " '）转义为对应的 HTML 实体。最后读出 innerHTML 就得到了安全的 HTML 片段。
 *
 * 例：escapeHtml('<script>alert(1)</script>')
 *     → '&lt;script&gt;alert(1)&lt;/script&gt;'
 *
 * @param {string} str — 需要转义的原始字符串（通常是用户输入）
 * @returns {string} 转义后的 HTML 安全字符串
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;   // 使用 textContent 自动转义，不会执行 HTML
  return div.innerHTML;    // 读出已被转义的字符串
}

// ============================================================================
// 5. 添加任务 —— POST /api/tasks
// ============================================================================

/**
 * 向服务端发送 POST 请求创建一条新任务。
 * 成功后调用 fetchTasks() 刷新列表。
 *
 * @async
 * @param {string} title — 新任务的标题文本
 */
async function addTask(title) {
  try {
    // 向 /api/tasks 发送 POST，请求体为 JSON 格式的 { title }
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title })
    });

    // 如果服务端返回了错误（如标题为空、过长等验证失败），弹出提示
    if (!res.ok) {
      const data = await res.json();
      alert(data.error);   // 向用户展示具体错误信息
      return;
    }

    // 添加成功：重新拉取并渲染整个任务列表
    await fetchTasks();
  } catch (err) {
    console.error('addTask error:', err);
  }
}

// ============================================================================
// 6. 切换完成状态 —— PUT /api/tasks/:id
// ============================================================================

/**
 * 更新指定任务的完成/未完成状态。
 * 成功后调用 fetchTasks() 刷新列表。
 *
 * @async
 * @param {number} id        — 任务 ID
 * @param {number} completed — 1 表示已完成，0 表示未完成
 */
async function toggleTask(id, completed) {
  try {
    // 向 /api/tasks/:id 发送 PUT 请求，更新 completed 字段
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed })
    });

    if (!res.ok) throw new Error('Failed to update');

    // 更新成功：重新拉取并渲染整个任务列表
    await fetchTasks();
  } catch (err) {
    console.error('toggleTask error:', err);
  }
}

// ============================================================================
// 7. 删除任务 —— DELETE /api/tasks/:id
// ============================================================================

/**
 * 向服务端发送 DELETE 请求删除一条任务。
 * 成功后调用 fetchTasks() 刷新列表。
 *
 * @async
 * @param {number} id — 要删除的任务 ID
 */
async function deleteTask(id) {
  try {
    // 向 /api/tasks/:id 发送 DELETE 请求（无需请求体）
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'DELETE'
    });

    if (!res.ok) throw new Error('Failed to delete');

    // 删除成功：重新拉取并渲染整个任务列表
    await fetchTasks();
  } catch (err) {
    console.error('deleteTask error:', err);
  }
}

// ============================================================================
// 8. 事件委托 —— 统一处理任务列表中的点击事件
// ============================================================================

/**
 * 利用事件冒泡机制，在父容器 <ul> 上统一监听所有子元素的 click 事件。
 *
 * 这样做的好处：
 *   - 不需要为每条任务的每个按钮单独绑定事件（动态渲染的新任务也不需要额外处理）
 *   - 减少了事件监听器数量，性能更优
 *
 * 通过 HTML 中预设的 data-action 属性区分不同操作：
 *   - data-action="toggle"  → 切换复选框，调用 toggleTask
 *   - data-action="delete"  → 点击删除按钮，调用 deleteTask（删除前弹确认框）
 */
taskList.addEventListener('click', (e) => {
  // e.target 是实际被点击的元素（可能是 <input> 或 <button>）
  const target = e.target;

  // 读取自定义属性 data-action 和 data-id
  const action = target.dataset.action;          // 操作类型: 'toggle' 或 'delete'
  const id = parseInt(target.dataset.id, 10);    // 任务 ID（字符串 → 整数）

  if (action === 'toggle') {
    // 勾选/取消勾选：将 checked 布尔值转为 1 或 0 传给后端
    toggleTask(id, target.checked ? 1 : 0);
  } else if (action === 'delete') {
    // 删除：先弹出确认对话框，用户确认后才发送请求
    if (confirm('确定删除这条任务吗？')) {
      deleteTask(id);
    }
  }
  // 如果 action 不是 toggle 或 delete（比如点到了 <span> 标题文字），则忽略
});

// ============================================================================
// 9. 表单提交处理 —— 添加新任务
// ============================================================================

/**
 * 监听添加表单的 submit 事件。
 * 阻止默认的表单提交行为（会刷新页面），改为用 AJAX 方式发送。
 */
form.addEventListener('submit', (e) => {
  e.preventDefault();  // 阻止浏览器默认的页面刷新/跳转

  // 获取输入框内容并去除首尾空白字符
  const title = input.value.trim();

  // 空字符串不做任何处理（防止创建空白任务）
  if (!title) return;

  // 调用异步添加函数
  addTask(title);

  // 清空输入框并重新聚焦，方便用户连续添加多条任务
  input.value = '';
  input.focus();
});

// ============================================================================
// 10. 页面初始化 —— 首次加载任务列表
// ============================================================================

// 当脚本执行时（即页面加载完成时），立即发起请求获取服务端数据
fetchTasks();

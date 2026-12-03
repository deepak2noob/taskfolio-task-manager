const $ = (id) => document.getElementById(id);
const labels = { todo: 'To do', doing: 'In progress', done: 'Done' };
let filter = '';
let editingId = null;
let deleteTarget = null;
let latestLoad = 0;

$('today').textContent = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', year: 'numeric'
}).format(new Date());

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request failed.');
  return result;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function taskRow(task) {
  const row = element('li', '', 'task');
  row.append(element('span', labels[task.status], 'status ' + task.status));
  row.append(element('h3', task.title));
  if (task.notes) row.append(element('p', task.notes));

  const actions = element('div', '', 'row-actions');
  const edit = element('button', 'Edit');
  edit.setAttribute('aria-label', 'Edit ' + task.title);
  edit.addEventListener('click', () => {
    editingId = task.id;
    $('title').value = task.title;
    $('notes').value = task.notes;
    $('status').value = task.status;
    $('editor-title').textContent = 'Edit task';
    $('save').textContent = 'Save changes';
    $('cancel').hidden = false;
    $('form-error').textContent = '';
    $('title').focus();
  });
  const remove = element('button', 'Delete');
  remove.setAttribute('aria-label', 'Delete ' + task.title);
  remove.addEventListener('click', () => {
    deleteTarget = task;
    $('delete-name').textContent = task.title;
    $('delete-dialog').showModal();
  });
  actions.append(edit, remove);
  row.append(actions);
  return row;
}

function showState(title, note, retry = false) {
  $('state-title').textContent = title;
  $('state-note').textContent = note;
  $('retry').hidden = !retry;
  $('list-state').hidden = false;
}

async function loadTasks() {
  // A fast typist can start a second search before the first one returns.
  const loadNumber = ++latestLoad;
  const q = $('search').value.trim();
  const params = new URLSearchParams({ q, status: filter });
  try {
    const tasks = await request('/api/tasks?' + params);
    if (loadNumber !== latestLoad) return;
    $('count').textContent = tasks.length + (tasks.length === 1 ? ' task' : ' tasks');
    $('tasks').replaceChildren(...tasks.map(taskRow));
    if (tasks.length) {
      $('list-state').hidden = true;
    } else if (q || filter) {
      showState('No matching tasks', 'Try another search or choose All tasks.');
    } else {
      showState('A fresh page', 'Add your first task to start your list.');
    }
  } catch (error) {
    if (loadNumber !== latestLoad) return;
    $('count').textContent = '';
    $('tasks').replaceChildren();
    showState('Could not load tasks', 'Check that the server is running.', true);
  }
}

function selectFilter(value) {
  filter = value;
  document.querySelectorAll('[data-filter]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.filter === value));
  });
}

function resetEditor() {
  editingId = null;
  $('task-form').reset();
  $('editor-title').textContent = 'New task';
  $('save').textContent = 'Add task';
  $('cancel').hidden = true;
  $('form-error').textContent = '';
}

$('task-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = $('title').value.trim();
  if (!title) {
    $('form-error').textContent = 'Enter a task title.';
    $('title').focus();
    return;
  }
  const creating = editingId === null;
  const path = creating ? '/api/tasks' : '/api/tasks/' + editingId;
  const task = { title, notes: $('notes').value.trim(), status: $('status').value };
  $('form-error').textContent = '';
  $('save').disabled = true;
  $('cancel').disabled = true;
  $('tasks').inert = true;
  try {
    await request(path, {
      method: creating ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task)
    });
    resetEditor();
    if (creating) {
      selectFilter('');
      $('search').value = '';
    }
    $('feedback').textContent = creating ? 'Task added.' : 'Changes saved.';
    await loadTasks();
  } catch (error) {
    $('form-error').textContent = error.message;
  } finally {
    $('save').disabled = false;
    $('cancel').disabled = false;
    $('tasks').inert = false;
  }
});

$('cancel').addEventListener('click', () => { resetEditor(); $('title').focus(); });
$('keep').addEventListener('click', () => $('delete-dialog').close());
$('delete-confirm').addEventListener('click', async () => {
  const id = deleteTarget.id;
  $('delete-confirm').disabled = true;
  try {
    await request('/api/tasks/' + id, { method: 'DELETE' });
    if (editingId === id) resetEditor();
    $('feedback').textContent = 'Task deleted.';
    $('delete-dialog').close();
    await loadTasks();
  } catch (error) {
    $('delete-dialog').close();
    $('feedback').textContent = error.message;
  } finally {
    $('delete-confirm').disabled = false;
  }
});

for (const button of document.querySelectorAll('[data-filter]')) {
  button.addEventListener('click', () => { selectFilter(button.dataset.filter); loadTasks(); });
}
$('search').addEventListener('input', loadTasks);
$('retry').addEventListener('click', loadTasks);
loadTasks();

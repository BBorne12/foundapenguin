// If the app's files don't all arrive, try once more, then say so instead of showing an empty screen.
addEventListener('error', e => {
  if (e.target.id !== 'main') return;
  let tried = 1;
  try { tried = +sessionStorage.getItem('tried') || 0; sessionStorage.setItem('tried', tried + 1); } catch {}
  if (!tried) return setTimeout(() => location.reload(), 600);
  const p = document.createElement('p'), b = document.createElement('button');
  p.textContent = 'The game couldn’t load. Check your signal, then try again.';
  b.textContent = 'Try again'; b.className = 'go'; b.onclick = () => location.reload();
  const app = document.getElementById('app'); app.style.padding = '40px 24px'; app.replaceChildren(p, b);
}, true);

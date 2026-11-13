document.addEventListener('DOMContentLoaded', function () {
  console.log('index.js loaded');
  var el = document.getElementById('bars'), h = '';
  var warn = {23:1, 61:1}, bad = {44:1};
  for (var i = 0; i < 90; i++) {
    h += '<span' + (bad[i] ? ' class="bad"' : warn[i] ? ' class="warn"' : '') + '></span>';
  }
  el.innerHTML = h;
  document.getElementById('yr').textContent = new Date().getFullYear();
});
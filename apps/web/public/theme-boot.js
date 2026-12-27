try {
  var d = document.documentElement;
  d.dataset.theme = localStorage.getItem('ribat.theme') || 'calm';
  d.dataset.pattern = localStorage.getItem('ribat.pattern') || 'on';
} catch (e) {
  document.documentElement.dataset.theme = 'emerald';
}

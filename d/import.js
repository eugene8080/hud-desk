const fragment = location.hash;
const status = document.getElementById('status');
if (/^#[A-Za-z0-9_-]{1,32768}$/.test(fragment)) {
  const input = document.getElementById('link');
  input.value = 'https://huddesk.ai/d' + fragment;
  document.getElementById('actions').hidden = false;
  document.getElementById('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent = 'Link copied.';
    } catch {
      input.focus();
      input.select();
      status.textContent = 'Select and copy the link above.';
    }
  });
} else {
  document.getElementById('instructions').hidden = true;
  status.textContent = 'This address is missing a valid HUD design link. Ask the sender for the full link or the design file.';
}

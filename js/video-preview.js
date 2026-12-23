/* Thrash Video Tools — per-tool video preview helpers */

const videoPreview = (() => {
  // Attach an object URL to a video element and (optionally) play
  function attach(videoId, url, play = false) {
    const video = document.getElementById(videoId);
    if (!video) return;
    if (video.src && video.src.startsWith('blob:')) {
      core.revokeObjectURL(video.src);
    }
    video.src = url;
    video.style.display = ''; // may have been hidden with the previous file
    if (play) {
      video.play().catch(() => {}); // autoplay may be blocked
    }
  }

  function release(videoId) {
    const video = document.getElementById(videoId);
    if (!video) return;
    if (video.src && video.src.startsWith('blob:')) {
      core.revokeObjectURL(video.src);
    }
    video.src = '';
    video.load();
  }

  return { attach, release };
})();

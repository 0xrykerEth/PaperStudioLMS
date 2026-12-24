import { useState } from 'react';

// Shows the YouTube thumbnail first and only loads the player when clicked (faster pages, no tracking until play).
// Works for public and unlisted videos; private videos can't be embedded.
export default function VideoEmbed({ videoId, title }) {
  const [playing, setPlaying] = useState(false);
  if (playing) {
    return (
      <div className="video-frame">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
          title={title || 'YouTube video'}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  }
  return (
    <button type="button" className="video-frame video-thumb" onClick={() => setPlaying(true)} aria-label={`Play ${title || 'video'}`}>
      <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" loading="lazy" />
      <span className="video-play">▶</span>
      {title && <span className="video-title">{title}</span>}
    </button>
  );
}

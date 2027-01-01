// Live camera. Frames are only drawn on this page, never recorded or sent.

export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera access here', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } },
  });
  video.srcObject = stream;
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  try {
    await video.play();
  } catch (error) {
    close();
    throw error;
  }
  return { close, track: stream.getVideoTracks()[0] };
}

export function cameraProblem(error) {
  if (error.name === 'NotAllowedError') return 'The camera is blocked. Allow it in your browser settings, or upload a photo.';
  if (error.name === 'NotFoundError') return 'No camera found. Upload a photo instead.';
  return 'The camera could not start. Upload a photo instead.';
}

// The centred square of the video, as shown in the viewfinder.
export function drawSquare(video, ctx, size) {
  const { videoWidth: w, videoHeight: h } = video;
  const side = Math.min(w, h);
  ctx.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
}

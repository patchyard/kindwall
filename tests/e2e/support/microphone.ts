/**
 * Chromium's fake camera works everywhere, but its fake microphone never opens in headless
 * mode on macOS. This swaps in a tone generator for the audio track. Runs inside the page.
 */
export function toneAsMicrophone() {
  const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const stream = await original({ video: constraints?.video ?? false });
    if (constraints?.audio) {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const destination = context.createMediaStreamDestination();
      oscillator.connect(destination);
      oscillator.start();
      destination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }
    return stream;
  };
}

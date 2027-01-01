// Native media volume stops at 1. Only route a player through Web Audio once it needs amplification.
// A media element may be associated with a MediaElementAudioSourceNode only once in its lifetime.
export function createPreviewMixer(openContext = () => new AudioContext({ latencyHint: 'interactive' })) {
  let context: AudioContext | undefined;
  let unavailable = false;
  let active = false;
  const channels = new WeakMap<HTMLMediaElement, { source: MediaElementAudioSourceNode; gain: GainNode } | null>();

  function connect(media: HTMLMediaElement) {
    try {
      context ??= openContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
      const gain = context.createGain();
      gain.connect(context.destination);
      const source = context.createMediaElementSource(media);
      source.connect(gain);
      return { source, gain };
    } catch {
      // Keep native playback available if the system cannot provide an audio device.
      if (!context) unavailable = true;
      return null;
    }
  }

  function setVolume(media: HTMLMediaElement, value: number, peak = value) {
    let channel = channels.get(media);
    // Route before the first sample of a fade. Changing output paths mid-clip shifts the decoder clock.
    if (channel === undefined && active && peak > 1 && !unavailable) {
      channel = connect(media);
      channels.set(media, channel);
    }
    if (channel) {
      if (channel.gain.gain.value !== Math.fround(value)) channel.gain.gain.value = value;
      if (media.volume !== 1) media.volume = 1;
    } else {
      const native = Math.min(value, 1);
      if (media.volume !== native) media.volume = native;
    }
  }

  function release(media: HTMLMediaElement) {
    const channel = channels.get(media);
    channel?.source.disconnect();
    channel?.gain.disconnect();
    channels.delete(media);
  }

  function setPlaying(playing: boolean) {
    active = playing;
    if (!context || context.state === 'closed') return;
    if (playing) void context.resume().catch(() => {});
    else void context.suspend().catch(() => {});
  }

  function dispose() {
    if (context) void context.close().catch(() => {});
    context = undefined;
  }

  return { setVolume, release, setPlaying, dispose };
}

export type PreviewMixer = ReturnType<typeof createPreviewMixer>;

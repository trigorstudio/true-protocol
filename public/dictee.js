// Enregistre le micro et rend un WAV mono 16 kHz en base64, lisible par le modèle quel que soit le navigateur.
window.TrueDictee = {
  possible: Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.OfflineAudioContext),
  async demarre({ maximum = 90_000, surFin }) {
    const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const morceaux = [];
    const magneto = new MediaRecorder(flux);
    magneto.ondataavailable = event => morceaux.push(event.data);
    const limite = setTimeout(() => magneto.stop(), maximum);
    magneto.onstop = () => {
      clearTimeout(limite);
      flux.getTracks().forEach(piste => piste.stop());
      surFin(new Blob(morceaux, { type: magneto.mimeType }));
    };
    magneto.start();
    return () => { if (magneto.state !== 'inactive') magneto.stop(); };
  },
  async enWav(blob) {
    const lecture = new OfflineAudioContext(1, 1, 16000);
    const source = await lecture.decodeAudioData(await blob.arrayBuffer());
    const rendu = new OfflineAudioContext(1, Math.max(1, Math.ceil(source.duration * 16000)), 16000);
    const noeud = rendu.createBufferSource();
    noeud.buffer = source;
    noeud.connect(rendu.destination);
    noeud.start();
    const son = (await rendu.startRendering()).getChannelData(0);
    const vue = new DataView(new ArrayBuffer(44 + son.length * 2));
    const mot = (position, texte) => [...texte].forEach((c, i) => vue.setUint8(position + i, c.charCodeAt(0)));
    mot(0, 'RIFF'); vue.setUint32(4, 36 + son.length * 2, true); mot(8, 'WAVEfmt ');
    vue.setUint32(16, 16, true); vue.setUint16(20, 1, true); vue.setUint16(22, 1, true);
    vue.setUint32(24, 16000, true); vue.setUint32(28, 32000, true); vue.setUint16(32, 2, true); vue.setUint16(34, 16, true);
    mot(36, 'data'); vue.setUint32(40, son.length * 2, true);
    son.forEach((v, i) => vue.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    const octets = new Uint8Array(vue.buffer);
    let binaire = '';
    for (let i = 0; i < octets.length; i += 8192) binaire += String.fromCharCode(...octets.subarray(i, i + 8192));
    return btoa(binaire);
  },
};

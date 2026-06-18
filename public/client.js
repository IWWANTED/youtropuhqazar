const socket = io();

const remoteVideo = document.getElementById('remoteVideo');
const localVideo = document.getElementById('localVideo');
const statusBadge = document.getElementById('status');
const statusText = document.getElementById('status-text');
const loaderScreen = document.getElementById('loader-screen');

const micBtn = document.getElementById('mic');
const camBtn = document.getElementById('cam');
const nextBtn = document.getElementById('next');

let localStream = null;
let peer = null;
let currentPartner = null;
let micEnabled = true;
let camEnabled = true;

async function init() {
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localVideo.srcObject = localStream;
    setInterfaceState('searching', "Recherche...");
    socket.emit('find-partner');
  } catch (err) {
    console.error(err);
    setInterfaceState('error', "Accès caméra refusé");
  }
  if (window.lucide) lucide.createIcons();
}

function setInterfaceState(state, text) {
  statusText.textContent = text;
  
  if (state === 'connected') {
    statusBadge.classList.add('active');
    loaderScreen.classList.add('hidden');
    remoteVideo.classList.remove('fade-out');
  } else {
    statusBadge.classList.remove('active');
    loaderScreen.classList.remove('hidden');
    remoteVideo.classList.add('fade-out');
  }
}

function createPeerConnection(partnerId) {
  if (peer) {
    peer.close();
  }

  peer = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
  });

  localStream.getTracks().forEach(track => peer.addTrack(track, localStream));

  peer.ontrack = (e) => {
    if (e.streams && e.streams[0]) {
      remoteVideo.srcObject = e.streams[0];
    }
  };

  peer.onicecandidate = (e) => {
    if (e.candidate) {
      socket.emit('signal', { to: partnerId, signal: { candidate: e.candidate } });
    }
  };
}

socket.on('matched', async ({ partnerId, initiator }) => {
  currentPartner = partnerId;
  createPeerConnection(partnerId);
  setInterfaceState('connected', "En ligne");

  if (initiator) {
    try {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit('signal', { to: partnerId, signal: { offer } });
    } catch (err) {
      console.error(err);
    }
  }
});

socket.on('signal', async data => {
  if (!peer && data.from) {
    currentPartner = data.from;
    createPeerConnection(data.from);
  }

  try {
    if (data.signal.offer) {
      await peer.setRemoteDescription(new RTCSessionDescription(data.signal.offer));
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      socket.emit('signal', { to: data.from, signal: { answer } });
      setInterfaceState('connected', "En ligne");
    }

    if (data.signal.answer) {
      await peer.setRemoteDescription(new RTCSessionDescription(data.signal.answer));
    }

    if (data.signal.candidate && peer.remoteDescription) {
      await peer.addIceCandidate(new RTCIceCandidate(data.signal.candidate));
    }
  } catch (err) {
    console.error(err);
  }
});

function cleanupCall() {
  if (peer) {
    peer.close();
    peer = null;
  }
  remoteVideo.srcObject = null;
  currentPartner = null;
}

nextBtn.onclick = () => {
  cleanupCall();
  setInterfaceState('searching', "Recherche...");
  socket.emit('next');
};

socket.on('partner-left', () => {
  cleanupCall();
  setInterfaceState('searching', "Recherche...");
  socket.emit('find-partner');
});

// Mutex matériel
micBtn.onclick = () => {
  micEnabled = !micEnabled;
  localStream.getAudioTracks().forEach(t => t.enabled = micEnabled);
  micBtn.classList.toggle('off', !micEnabled);
  micBtn.innerHTML = micEnabled ? `<i data-lucide="mic"></i>` : `<i data-lucide="mic-off"></i>`;
  lucide.createIcons();
};

camBtn.onclick = () => {
  camEnabled = !camEnabled;
  localStream.getVideoTracks().forEach(t => t.enabled = camEnabled);
  camBtn.classList.toggle('off', !camEnabled);
  camBtn.innerHTML = camEnabled ? `<i data-lucide="video"></i>` : `<i data-lucide="video-off"></i>`;
  lucide.createIcons();
};

init();
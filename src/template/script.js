const WEBSOCKET_URL = 'ws://localhost:8080/ws';
const RECONNECT_INTERVAL = 3000;

const app = document.getElementById('app');
const artworkImg = document.getElementById('artwork');
const trackTitleData = document.getElementById('track-title');
const artistNameData = document.getElementById('artist-name');
const labelData = document.getElementById('label');
const bpmData = document.getElementById('bpm');
const keyData = document.getElementById('key');

let socket;
let reconnectTimer;

function connect() {
    socket = new WebSocket(WEBSOCKET_URL);

    socket.onopen = () => {
        console.log('Connected to Unbox Go poller');
        clearTimeout(reconnectTimer);
    };

    socket.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            updateOverlay(data);
        } catch (e) {
            console.error('Failed to parse message:', e);
        }
    };

    socket.onclose = () => {
        console.log('Disconnected. Reconnecting in ' + RECONNECT_INTERVAL + 'ms...');
        reconnectTimer = setTimeout(connect, RECONNECT_INTERVAL);
    };

    socket.onerror = (err) => {
        console.error('WebSocket error:', err);
        socket.close(); // Trigger onclose to reconnect
    };
}

function updateOverlay(data) {
    // If no artist or track, we might want to hide the overlay or show a default state
    if (!data.artist && !data.track) {
        app.classList.add('hidden');
        return;
    }

    // Populate data
    trackTitleData.textContent = data.track || 'Unknown Track';
    artistNameData.textContent = data.artist || 'Unknown Artist';

    // Artwork
    if (data.artwork) {
        artworkImg.src = `data:image/png;base64,${data.artwork}`;
        artworkImg.style.display = 'block';
    } else {
        // Use a placeholder or hide
        artworkImg.style.display = 'none'; // Or set a default placeholder
        // For premium feel, maybe a nice gradient or logo if available.
        // For now, if no artwork, we hide the img element or show a placeholder.
        // Let's keep the container but empty implies it might look weird.
        // Let's set a transparent pixel or similar if needed, or just hide.
        artworkImg.src = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjMzMzIi8+PC9zdmc+'; // Gray placeholder
    }

    // Metadata
    if (data.label) {
        labelData.textContent = data.label;
        labelData.classList.remove('hidden');
    } else {
        labelData.classList.add('hidden');
    }

    if (data.bpm) {
        bpmData.textContent = `${Math.round(data.bpm)} BPM`;
        bpmData.classList.remove('hidden');
    } else {
        bpmData.classList.add('hidden');
    }

    if (data.key) {
        keyData.textContent = data.key;
        keyData.classList.remove('hidden');
    } else {
        keyData.classList.add('hidden');
    }

    // Show the app container
    app.classList.remove('hidden');
}

// Start connection
connect();

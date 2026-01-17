const WEBSOCKET_URL = 'ws://localhost:8080/ws';
const RECONNECT_INTERVAL = 3000;

const app = document.getElementById('app');
const cardTemplate = document.getElementById('card-template');

let socket;
let reconnectTimer;
let config = {};

async function loadConfig() {
    try {
        const res = await fetch('/config');
        config = await res.json();
        console.log('Config loaded:', config);
    } catch (e) {
        console.error('Failed to load config:', e);
    }
}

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

function updateOverlay(dataRaw) {
    // Ensure data is array
    const dataList = Array.isArray(dataRaw) ? dataRaw : [dataRaw];

    // Check if we have any valid data
    const validItems = dataList.filter(d => d.artist || d.track);

    if (validItems.length === 0) {
        app.classList.add('hidden');
        return;
    }

    // Sort: Longer elapsed time to the left (descending order of elapsedTime)
    validItems.sort((a, b) => (b.elapsedTime || 0) - (a.elapsedTime || 0));

    // Clear existing
    app.innerHTML = '';
    app.classList.remove('hidden');

    // Render cards
    validItems.forEach(data => {
        const clone = cardTemplate.content.cloneNode(true);

        // Element selection within clone
        const artworkImg = clone.querySelector('.artwork');
        const deckLetter = clone.querySelector('.deck-letter');
        const trackTitleData = clone.querySelector('.track-title');
        const artistNameData = clone.querySelector('.artist-name');

        const labelData = clone.querySelector('.label');
        const bpmData = clone.querySelector('.bpm');
        const keyData = clone.querySelector('.key');
        const albumData = clone.querySelector('.album');
        const mixData = clone.querySelector('.mix');
        const remixerData = clone.querySelector('.remixer');
        const genreData = clone.querySelector('.genre');
        const commentData = clone.querySelector('.comment');
        const progressBar = clone.querySelector('.progress-bar');

        // Populate data
        trackTitleData.textContent = data.track || 'Unknown Track';
        artistNameData.textContent = data.artist || 'Unknown Artist';
        deckLetter.textContent = data.deck || '';

        // Artwork
        if (config.showArtwork !== false && data.artwork) {
            if (data.artwork.startsWith('data:')) {
                artworkImg.src = data.artwork;
            } else {
                artworkImg.src = `data:image/png;base64,${data.artwork}`;
            }
            artworkImg.style.display = 'block';
        } else {
            artworkImg.style.display = 'none';
        }

        // Helpers to toggle d-none
        const setContent = (el, text, prefix = '', configKey) => {
            // Check config if key provided (default true if config missing)
            const isVisible = configKey ? (config[configKey] !== false) : true;

            if (text && isVisible) {
                el.textContent = prefix + text;
                el.classList.remove('d-none');
            } else {
                el.classList.add('d-none');
            }
        };

        // Core fields visibility check
        if (config.showTitle === false) trackTitleData.classList.add('d-none');
        else trackTitleData.classList.remove('d-none');

        if (config.showArtist === false) artistNameData.classList.add('d-none');
        else artistNameData.classList.remove('d-none');

        if (config.showDeckLetter === false) deckLetter.classList.add('d-none');
        else deckLetter.classList.remove('d-none');

        setContent(labelData, data.label, '', 'showLabel');
        setContent(bpmData, data.bpm ? `${Math.round(data.bpm)} BPM` : null, '', 'showBpm');
        setContent(keyData, data.key, '', 'showKey');
        setContent(albumData, data.album, '', 'showAlbum');
        setContent(mixData, data.mix, '', 'showMix');
        setContent(remixerData, data.remixer, 'Remix: ', 'showRemixer');
        setContent(genreData, data.genre, '', 'showGenre');
        setContent(commentData, data.comment, '', 'showComment');

        // Progress Bar
        const showProgress = config.showProgressBar !== false;
        if (showProgress && data.trackLength && data.elapsedTime !== undefined) {
            const percent = Math.min(100, Math.max(0, (data.elapsedTime / data.trackLength) * 100));
            progressBar.style.width = `${percent}%`;
            progressBar.parentElement.classList.remove('d-none'); // Ensure wrapper is visible if bar is
        } else {
            progressBar.style.width = '0%';
            if (!showProgress) progressBar.parentElement.classList.add('d-none');
        }

        app.appendChild(clone);
    });
}

// Start connection
// Start connection
loadConfig().then(() => {
    connect();
});

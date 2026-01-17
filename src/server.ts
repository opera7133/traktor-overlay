
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import bodyParser from 'body-parser';
import * as http from 'http';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { parseFile } from 'music-metadata';
import { readFileSync, existsSync } from 'fs';

// --- Types ---

interface TraktorDeckData {
    filePath?: string;
    title?: string;
    artist?: string;
    album?: string;
    genre?: string;
    comment?: string;
    comment2?: string;
    label?: string;
    mix?: string;
    remixer?: string;
    key?: number;
    keyText?: string;
    gridOffset?: number;
    trackLength?: number;
    elapsedTime?: number;
    bpm?: number;
    tempo?: number;
    resultingKey?: string;
    isPlaying?: boolean;
    isSynced?: boolean;
    isKeyLockOn?: boolean;
    nextCuePos?: number;
    nextCueName?: string;
    nextCueType?: number;
}

interface TraktorChannelData {
    onAirLevel?: number;
    isOnAir?: boolean;
}

interface DeckState {
    deckLetter: string;
    data: TraktorDeckData;
    channel: TraktorChannelData;
    artwork?: string; // Data URL or base64 string
    lastUpdated: Date;
}

// Data sent to Overlay
interface OverlayData {
    artist: string;
    track: string;
    album?: string;
    label?: string;
    remixer?: string;
    mix?: string;
    genre?: string;
    comment?: string;
    bpm?: number;
    key?: string;
    artwork?: string;
    deck?: string;
    trackLength?: number;
    elapsedTime?: number;
}

// --- State ---

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const TRAKTOR_PORT = 8081;
const HTTP_PORT = 8080;

// Traktor state
const decks: Record<string, DeckState> = {
    'A': { deckLetter: 'A', data: {}, channel: { onAirLevel: 0, isOnAir: false }, lastUpdated: new Date() },
    'B': { deckLetter: 'B', data: {}, channel: { onAirLevel: 0, isOnAir: false }, lastUpdated: new Date() },
    'C': { deckLetter: 'C', data: {}, channel: { onAirLevel: 0, isOnAir: false }, lastUpdated: new Date() },
    'D': { deckLetter: 'D', data: {}, channel: { onAirLevel: 0, isOnAir: false }, lastUpdated: new Date() },
};

let lastBroadcastData: OverlayData[] | null = null;

// --- WebSocket ---

wss.on('connection', (ws) => {
    console.log('Client connected');
    const activeDecks = getActiveDecks();
    if (activeDecks.length > 0) {
        broadcastDecks(activeDecks, ws); // Send current state to new client
    }

    ws.on('close', () => {
        // console.log('Client disconnected');
    });
});

function broadcast(data: OverlayData[]) {
    // Basic change detection to avoid spamming logs (broadcasting is cheap, logging is noisy)
    if (shouldLogBroadcast(data)) {
      const titles = data.map(d => `${d.artist} - ${d.track} [${d.deck}]`).join(', ');
      console.log(`Broadcasting: ${titles}`);
    }
    lastBroadcastData = data;
    const message = JSON.stringify(data);
    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

function mapDeckToOverlay(deck: DeckState): OverlayData {
    return {
        deck: deck.deckLetter,
        artist: deck.data.artist || '',
        track: deck.data.title || '',
        album: deck.data.album,
        label: deck.data.label,
        remixer: deck.data.remixer,
        mix: deck.data.mix,
        genre: deck.data.genre,
        comment: deck.data.comment,
        bpm: deck.data.bpm,
        key: deck.data.keyText || deck.data.resultingKey,
        artwork: deck.artwork,
        trackLength: deck.data.trackLength,
        elapsedTime: deck.data.elapsedTime
    };
}

function broadcastDecks(decksToBroadcast: DeckState[], specificClient?: WebSocket) {
    const data: OverlayData[] = decksToBroadcast.map(mapDeckToOverlay);

    if (specificClient) {
        if (specificClient.readyState === WebSocket.OPEN) {
            specificClient.send(JSON.stringify(data));
        }
    } else {
        broadcast(data);
    }
}

function shouldLogBroadcast(data: OverlayData[]): boolean {
    if (!lastBroadcastData) return true;
    if (lastBroadcastData.length !== data.length) return true;

    // Check if titles changed
    for (let i = 0; i < data.length; i++) {
        if (lastBroadcastData[i]?.track !== data[i]?.track) return true;
        if (lastBroadcastData[i]?.artist !== data[i]?.artist) return true;
    }
    return false;
}

// --- Traktor Logic ---

function getActiveDecks(): DeckState[] {
    // Sort decks to find the most "active" ones
    const sorted = Object.values(decks).sort((a, b) => {
        const levelA = a.channel.onAirLevel ?? 0;
        const levelB = b.channel.onAirLevel ?? 0;

        // Priority 1: significantly higher On Air Level
        if (Math.abs(levelA - levelB) > 0.05) {
            return levelB - levelA;
        }

        // Priority 2: Is Playing state
        const numPlayingA = a.data.isPlaying ? 1 : 0;
        const numPlayingB = b.data.isPlaying ? 1 : 0;
        if (numPlayingA !== numPlayingB) return numPlayingB - numPlayingA;

        // Priority 3: Recently updated
        return b.lastUpdated.getTime() - a.lastUpdated.getTime();
    });

    // Strategy: Return all decks that are effectively "Active".
    // Active means: Currently Playing OR On Air (Volume up).
    // If no decks are active, return the top 1 (most recently updated/interacted).

    const active = sorted.filter(d =>
        (d.data.isPlaying) || ((d.channel.onAirLevel ?? 0) > 0.01)
    );

    if (active.length === 0) {
        // Nothing happening, show the last known deck
        return sorted[0] ? [sorted[0]] : [];
    }

    return active.slice(0, 2);
}

// Helper to update deck
async function handleDeckUpdate(deckLetter: string, payload: TraktorDeckData, isFullLoad: boolean) {
    if (!decks[deckLetter]) return;
    const deck = decks[deckLetter];

    const oldFilePath = deck.data.filePath;

    // Merge data
    Object.assign(deck.data, payload);
    // Check file path change for artwork
    if (deck.data.filePath && deck.data.filePath !== oldFilePath) {
        await fetchArtwork(deck);
    }

    deck.lastUpdated = new Date();

    checkAndBroadcast();
}

async function handleChannelUpdate(channelIndex: number, payload: TraktorChannelData) {
    // Map Channel 1->A, 2->B, 3->C, 4->D
    const letters = ['A', 'B', 'C', 'D'];
    const letter = letters[channelIndex - 1];
    if (!letter || !decks[letter]) return;

    const deck = decks[letter];
    Object.assign(deck.channel, payload);

    // Channel update also indicates activity, so update timestamp slightly?
    // Maybe not, we want explicit deck actions to win on LastUpdated if levels are tied.

    checkAndBroadcast();
}

async function fetchArtwork(deck: DeckState) {
    deck.artwork = undefined;
    if (!deck.data.filePath) return;

    try {
        let fp = deck.data.filePath;
        // Mac: /Volumes/Macintosh HD/... or /Users/...
        // The QML might send standard paths.

        const metadata = await parseFile(fp);
        const picture = metadata.common.picture?.[0];
        if (picture) {
            deck.artwork = `data:${picture.format};base64,${picture.data.toBase64()}`;
        }
    } catch (e) {
        // console.error(`Artwork error for ${deck.data.filePath}:`, e);
    }
}

function checkAndBroadcast() {
    const active = getActiveDecks();
    if (active.length > 0) {
        broadcastDecks(active);
    }
}

// --- Express Server ---

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'template'))); // Serve static files

// Traktor Endpoints
const traktorApp = express();
traktorApp.use(bodyParser.json({ limit: '50mb' }));

traktorApp.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// deckLoaded/A
traktorApp.post('/deckLoaded/:deck', async (req, res) => {
    const deck = req.params.deck;
    //console.log("/deckLoaded", req.body)
    await handleDeckUpdate(deck, req.body, true);
    res.send('OK');
});

// updateDeck/A
traktorApp.post('/updateDeck/:deck', async (req, res) => {
    const deck = req.params.deck;
    await handleDeckUpdate(deck, req.body, false);
    res.send('OK');
});

// updateChannel/1
traktorApp.post('/updateChannel/:id', async (req, res) => {
    const id = parseInt(req.params.id);
    await handleChannelUpdate(id, req.body);
    res.send('OK');
});

traktorApp.post('/updateMasterClock', (req, res) => {
    // console.log('Master Clock', req.body);
    res.send('OK');
});

const CONFIG_PATH = path.join(__dirname, 'config.json');

app.get('/config', (req, res) => {
    try {
        if (existsSync(CONFIG_PATH)) {
            const config = readFileSync(CONFIG_PATH, 'utf8');
            res.json(JSON.parse(config));
        } else {
            res.json({});
        }
    } catch (e) {
        console.error('Error reading config:', e);
        res.status(500).json({ error: 'Failed to read config' });
    }
});

// Start
server.listen(HTTP_PORT, () => {
   console.log(`Overlay running at http://localhost:${HTTP_PORT}`);
});

traktorApp.listen(TRAKTOR_PORT, () => {
    console.log(`Traktor API running at http://localhost:${TRAKTOR_PORT}`);
});

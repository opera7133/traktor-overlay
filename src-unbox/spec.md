## **Developer API: WebSocket Integration**

You can connect to the Unbox Go poller via a WebSocket connection to receive real-time track updates.

-   **Endpoint**: `ws://localhost:8080/ws`
-   **Message Format**: JSON

When a new track is detected or track information is updated, the poller will send a JSON message to all connected WebSocket clients. The message will have the following structure:

```json
{
  "artist": "Artist Name",
  "track": "Track Title",
  "label": "Label Name (optional)",
  "remix": "Remixer Name (optional)",
  "artwork": "base64_encoded_image_data (optional)",
  "bpm": "128.0 (optional)",
  "key": "C#m (optional)",
  "genre": "Techno (optional)",
  "album": "Album Name (optional)",
  "comments": "Comments (optional)",
  "date": "Release Date String (optional)"
}
```

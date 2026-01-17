# Traktor Overlay

Now playing overlay for Traktor.

> [!NOTE]
> This overlay is only available if you are not using a Traktor Kontrol D2.

## Quickstart

### Setup

Make sure you have [Node.js](https://nodejs.org/) and [bun](https://bun.sh) installed.

Install the dependencies and run the script.

```sh
bun install
bun start
```

Next, copy `src-api/D2` into your Traktor directory.

> [!NOTE]
> Backing up your existing D2 folder before copying it.

macOS: `/Applications/Native Instruments/Traktor Pro 3/Traktor.app/Contents/Resources/qml/CSI`

Windows: `C:\Program Files\Native Instruments\Traktor Pro 3\Resources64\qml\CSI`

Launch Traktor, go to `Preferences > Controller Manager > Devices`, then `Add... > Traktor > Kontrol D2`

### Overlay

Add the browser source to OBS,  and point it to `http://localhost:8080/overlay.html`.

## Traktor API

This overlay uses [ErikMinekus/traktor-api-client](https://github.com/ErikMinekus/traktor-api-client) (MIT License). (-> `src-api/D2`)

The only change is that the port is now 8081.

## License

MIT

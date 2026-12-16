import { Linking, Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';

// MapLibre GL JS with OpenFreeMap tiles (free, no key) inside a WebView, because the native
// MapLibre module doesn't run in Expo Go. Pinned to the version the website uses.
const MAPLIBRE = 'https://unpkg.com/maplibre-gl@6.22.0/dist';

function mapPage(lat: number, lng: number) {
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<link rel="stylesheet" href="${MAPLIBRE}/maplibre-gl.css">
<style>html, body, #map { margin: 0; height: 100%; background: #e8efe9; }</style>
</head><body><div id="map"></div><script type="module">
import * as maplibregl from '${MAPLIBRE}/maplibre-gl.mjs';
const map = new maplibregl.Map({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/liberty',
  center: [${lng}, ${lat}],
  zoom: 11,
  interactive: false,
  attributionControl: { compact: false },
});
new maplibregl.Marker({ color: '${Colors.accent}' }).setLngLat([${lng}, ${lat}]).addTo(map);
</script></body></html>`;
}

/** Where the summit is, with a button that opens the phone's maps app for directions. */
export function TrailMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const label = encodeURIComponent(name);
  const mapsUrl =
    Platform.OS === 'ios'
      ? `https://maps.apple.com/?ll=${lat},${lng}&q=${label}`
      : Platform.OS === 'android'
        ? `geo:${lat},${lng}?q=${lat},${lng}(${label})`
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Icon name="map-outline" size={22} color="textHeading" />
        <ThemedText type="headline" themeColor="textHeading">
          Where it is
        </ThemedText>
      </View>
      {/* react-native-webview has no web build; the web render shows only the button. */}
      {Platform.OS !== 'web' ? (
        <View
          style={styles.map}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Map showing the summit of ${name}`}>
          <WebView
            source={{ html: mapPage(lat, lng) }}
            originWhitelist={['*']}
            scrollEnabled={false}
            pointerEvents="none"
            style={styles.web}
          />
        </View>
      ) : null}
      <Button
        label="Open in Maps"
        icon="directions"
        variant="outline"
        size="sm"
        onPress={() => void Linking.openURL(mapsUrl)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three - 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  map: { height: 200, borderRadius: Radius.md, overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});

let map;
let fromMarker = null;
let toMarker = null;
let routeLine = null;

function initMap() {
    const mapContainer = document.getElementById('routeMap');
    if (!mapContainer) return;
    
    map = L.map('routeMap').setView([53.9, 27.56], 7);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CartoDB',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(map);
    
    map.on('click', onMapClick);
    
    const fromCity = document.getElementById('fromCity');
    const toCity = document.getElementById('toCity');
    if (fromCity) fromCity.addEventListener('change', updateRouteFromCities);
    if (toCity) toCity.addEventListener('change', updateRouteFromCities);
}

function drawLine() {
    if (fromMarker && toMarker) {
        if (routeLine) map.removeLayer(routeLine);
        routeLine = L.polyline([fromMarker.getLatLng(), toMarker.getLatLng()], { color: '#0066CC', weight: 4 }).addTo(map);
        map.fitBounds([fromMarker.getLatLng(), toMarker.getLatLng()]);
    }
}

function onMapClick(e) {
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;
    
    if (!fromMarker) {
        fromMarker = L.marker([lat, lng]).addTo(map);
        fromMarker.bindPopup('Отправление').openPopup();
        if (document.getElementById('fromCity')) document.getElementById('fromCity').value = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    } else if (!toMarker) {
        toMarker = L.marker([lat, lng]).addTo(map);
        toMarker.bindPopup('Назначение').openPopup();
        if (document.getElementById('toCity')) document.getElementById('toCity').value = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        drawLine();
    } else {
        clearMarkers();
        fromMarker = L.marker([lat, lng]).addTo(map);
        fromMarker.bindPopup('Отправление').openPopup();
    }
}

function clearMarkers() {
    if (fromMarker) map.removeLayer(fromMarker);
    if (toMarker) map.removeLayer(toMarker);
    if (routeLine) map.removeLayer(routeLine);
    fromMarker = null;
    toMarker = null;
    routeLine = null;
}

function updateRouteFromCities() {
    clearMarkers();
}
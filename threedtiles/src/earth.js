import * as THREE from 'three';
import { OGC3DTile, getOGC3DTilesCopyrightInfo } from './tileset/OGC3DTile';
import { TileLoader } from './tileset/TileLoader';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader';
import Stats from 'three/addons/libs/stats.module.js';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const GOOGLE_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
if (!GOOGLE_API_KEY) {
    console.error(
        'Missing VITE_GOOGLE_MAPS_API_KEY. ' +
        'Create a .env file with VITE_GOOGLE_MAPS_API_KEY=your_key or pass it as an env var.'
    );
}

// Default location: New York City
const DEFAULT_LAT = 40.7484;
const DEFAULT_LON = -73.9857;
const DEFAULT_HEIGHT = 400; // meters above ground

// WGS84 constants
const WGS84_A = 6378137.0;
const WGS84_E2 = 0.006694379990141316;
const DEG2RAD = Math.PI / 180;

// ---------------------------------------------------------------------------
// Three.js setup
// ---------------------------------------------------------------------------
const container = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a1a);

// Camera
const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.5,
    100000
);
camera.position.set(0, DEFAULT_HEIGHT, DEFAULT_HEIGHT * 0.8);
camera.matrixAutoUpdate = true;

// Renderer
const renderer = new THREE.WebGLRenderer({
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);

// Lights
scene.add(new THREE.AmbientLight(0xffffff, 2.5));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
dirLight.position.set(1, 2, 1).normalize();
scene.add(dirLight);

// Stats (fps)
const stats = Stats();
stats.dom.style.left = 'auto';
stats.dom.style.right = '16px';
stats.dom.style.top = '80px';
document.body.appendChild(stats.dom);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.rotateSpeed = 0.4;
controls.panSpeed = 0.6;
controls.minDistance = 5;
controls.maxDistance = 500000;
controls.maxPolarAngle = Math.PI * 0.85;
controls.update();

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Tile loader
// ---------------------------------------------------------------------------
const ktx2Loader = new KTX2Loader();
ktx2Loader.setTranscoderPath('https://storage.googleapis.com/ogc-3d-tiles/basis/').detectSupport(renderer);

const tileLoader = new TileLoader({
    downloadParallelism: 32,
    renderer: renderer,
    maxCachedItems: 0,
    timeout: 8000,
    meshCallback: (mesh, geometricError) => {
        mesh.material.metalness = 0;
        mesh.material.side = THREE.FrontSide;
    },
    pointsCallback: (points, geometricError) => {
        points.material.size = Math.min(1.0, 0.03 * Math.sqrt(geometricError));
        points.material.sizeAttenuation = true;
    },
});

// ---------------------------------------------------------------------------
// Google 3D Tiles
// ---------------------------------------------------------------------------
let googleTiles = null;
let currentLat = DEFAULT_LAT;
let currentLon = DEFAULT_LON;
let currentHeight = DEFAULT_HEIGHT;
let geometricErrorMultiplier = 0.5;

function llhToCartesian(longitude, latitude, height) {
    const lon = longitude * DEG2RAD;
    const lat = latitude * DEG2RAD;
    const sinLat = Math.sin(lat);
    const cosLat = Math.cos(lat);
    const sinLon = Math.sin(lon);
    const cosLon = Math.cos(lon);
    const N = WGS84_A / Math.sqrt(1.0 - WGS84_E2 * sinLat * sinLat);
    const nph = N + height;
    return new THREE.Vector3(
        nph * cosLat * cosLon,
        nph * cosLat * sinLon,
        ((1.0 - WGS84_E2) * N + height) * sinLat
    );
}

function earthAntiGeoreferencing(tiles, longitude, latitude, height) {
    const cartesian = llhToCartesian(longitude, latitude, height);
    const quat = new THREE.Quaternion();
    quat.setFromUnitVectors(cartesian.clone().normalize(), new THREE.Vector3(0, 1, 0));

    const rotation = new THREE.Matrix4().makeRotationFromQuaternion(quat);
    const translation = new THREE.Matrix4().makeTranslation(-cartesian.x, -cartesian.y, -cartesian.z);

    tiles.matrix.multiplyMatrices(rotation, translation);
    tiles.matrix.decompose(tiles.position, tiles.quaternion, tiles.scale);
    tiles.updateMatrices();
}

function loadGoogleTiles() {
    if (googleTiles) {
        scene.remove(googleTiles);
        googleTiles.dispose();
        googleTiles = null;
    }

    googleTiles = new OGC3DTile({
        url: 'https://tile.googleapis.com/v1/3dtiles/root.json',
        queryParams: { key: GOOGLE_API_KEY },
        geometricErrorMultiplier: geometricErrorMultiplier,
        loadOutsideView: true,
        tileLoader: tileLoader,
        renderer: renderer,
        displayCopyright: true,
        static: false,
    });

    scene.add(googleTiles);
    flyTo(currentLat, currentLon, currentHeight);
    hideLoading();
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
function flyTo(lat, lon, height) {
    currentLat = lat;
    currentLon = lon;
    currentHeight = height || DEFAULT_HEIGHT;

    if (googleTiles) {
        earthAntiGeoreferencing(googleTiles, lon, lat, 0);
    }

    // Position camera above the target
    const camDist = currentHeight;
    camera.position.set(0, camDist, camDist * 0.6);
    controls.target.set(0, 0, 0);
    controls.update();

    updateInfoPanel();
}

// Smooth fly-to with animation
let flyAnimation = null;

function smoothFlyTo(lat, lon, height) {
    if (flyAnimation) cancelAnimationFrame(flyAnimation);

    const targetHeight = height || DEFAULT_HEIGHT;
    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();
    const startTime = performance.now();
    const duration = 1500; // ms

    // Immediately update georeferencing
    currentLat = lat;
    currentLon = lon;
    currentHeight = targetHeight;

    if (googleTiles) {
        earthAntiGeoreferencing(googleTiles, lon, lat, 0);
    }

    const endPos = new THREE.Vector3(0, targetHeight, targetHeight * 0.6);
    const endTarget = new THREE.Vector3(0, 0, 0);

    function animateStep() {
        const elapsed = performance.now() - startTime;
        const t = Math.min(elapsed / duration, 1);
        // ease out cubic
        const ease = 1 - Math.pow(1 - t, 3);

        camera.position.lerpVectors(startPos, endPos, ease);
        controls.target.lerpVectors(startTarget, endTarget, ease);
        controls.update();

        if (t < 1) {
            flyAnimation = requestAnimationFrame(animateStep);
        } else {
            flyAnimation = null;
        }
        updateInfoPanel();
    }
    flyAnimation = requestAnimationFrame(animateStep);
}

// ---------------------------------------------------------------------------
// Coordinate estimation from camera position
// ---------------------------------------------------------------------------
function estimateLatLonFromCamera() {
    // Approximate: the camera orbits around origin which maps to currentLat/currentLon
    // The altitude is roughly the camera distance to origin
    const dist = camera.position.length();
    return {
        lat: currentLat,
        lon: currentLon,
        alt: Math.round(dist),
    };
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------
function updateInfoPanel() {
    const est = estimateLatLonFromCamera();
    document.getElementById('info-lat').textContent = est.lat.toFixed(5);
    document.getElementById('info-lon').textContent = est.lon.toFixed(5);
    document.getElementById('info-alt').textContent = est.alt + ' m';
}

function updateCopyright() {
    const info = getOGC3DTilesCopyrightInfo();
    const el = document.getElementById('copyright');
    if (info && info.length) {
        el.textContent = info.join(' | ');
    }
}

function hideLoading() {
    const el = document.getElementById('loading');
    if (el) el.style.display = 'none';
}

// Search input
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');

function handleSearch() {
    const val = searchInput.value.trim();
    if (!val) return;

    // Parse "lat, lon" or "lat, lon, height"
    const parts = val.split(/[,\s]+/).map(Number).filter(n => !isNaN(n));
    if (parts.length >= 2) {
        const lat = parts[0];
        const lon = parts[1];
        const height = parts[2] || DEFAULT_HEIGHT;
        smoothFlyTo(lat, lon, height);
    }
}

searchBtn.addEventListener('click', handleSearch);
searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearch();
});

// Preset buttons
document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        const lat = parseFloat(btn.dataset.lat);
        const lon = parseFloat(btn.dataset.lon);
        const h = parseFloat(btn.dataset.h) || DEFAULT_HEIGHT;
        searchInput.value = `${lat}, ${lon}`;
        smoothFlyTo(lat, lon, h);
    });
});

// Detail slider
const detailSlider = document.getElementById('detail-slider');
const detailValue = document.getElementById('detail-value');
detailSlider.addEventListener('input', () => {
    const val = parseFloat(detailSlider.value);
    detailValue.textContent = val.toFixed(2);
    geometricErrorMultiplier = val;
    if (googleTiles) {
        googleTiles.setGeometricErrorMultiplier(val);
    }
});

// ---------------------------------------------------------------------------
// Animate
// ---------------------------------------------------------------------------
let previousFrame = performance.now();

function animate() {
    requestAnimationFrame(animate);

    const now = performance.now();
    const delta = now - previousFrame;
    if (delta < 1000 / 120) return; // cap at 120fps
    previousFrame = now;

    controls.update();

    if (tileLoader) tileLoader.update();
    if (googleTiles && !googleTiles.deleted) {
        const info = googleTiles.update(camera);
        if (info) {
            document.getElementById('info-tiles').textContent =
                Object.entries(info)
                    .filter(([k]) => k.toLowerCase().includes('tiles'))
                    .map(([k, v]) => `${k}: ${typeof v === 'number' ? Math.round(v) : v}`)
                    .join(', ') || '--';
        }
    }

    updateCopyright();
    updateInfoPanel();

    renderer.render(scene, camera);
    stats.update();
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
loadGoogleTiles();
requestAnimationFrame(animate);

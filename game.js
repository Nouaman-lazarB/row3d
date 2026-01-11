// =============================================
// 🔥 FIRE ARROW - Hand Tracking Shooting Game
// =============================================

// Game Configuration
const CONFIG = {
    FOV: 75,
    TARGET_COUNT: 15,
    TARGET_MIN_SIZE: 0.5,
    TARGET_MAX_SIZE: 3,
    TARGET_DISTANCE_MIN: 30,
    TARGET_DISTANCE_MAX: 80,
    ARROW_SPEED: 2.5,
    LOOK_SENSITIVITY: 1.2
};

// Game State
let score = 0;
let combo = 1;
let isDrawingArrow = false;
let arrowReady = false;
let arrows = [];
let targets = [];
let particles = [];

// Hand State
let leftHand = null;
let rightHand = null;
let rightHandOpen = false;
let wasRightHandOpen = false;

// =============================================
// Three.js Setup
// =============================================
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CONFIG.FOV, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setClearColor(0x000511);
document.body.appendChild(renderer.domElement);

// Camera rotation for 360° control
let cameraYaw = 0;
let cameraPitch = 0;

// =============================================
// Skybox / Space Environment
// =============================================
function createStarfield() {
    const starsGeometry = new THREE.BufferGeometry();
    const starCount = 3000;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
        // Spread stars in a sphere
        const radius = 200 + Math.random() * 300;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);

        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = radius * Math.cos(phi);

        // Star colors (white to blue)
        const color = new THREE.Color().setHSL(0.6, Math.random() * 0.3, 0.7 + Math.random() * 0.3);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
    }

    starsGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starsGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starsMaterial = new THREE.PointsMaterial({
        size: 1.5,
        vertexColors: true,
        transparent: true,
        opacity: 0.8
    });

    const starField = new THREE.Points(starsGeometry, starsMaterial);
    scene.add(starField);
}

createStarfield();

// =============================================
// Lighting
// =============================================
const ambientLight = new THREE.AmbientLight(0x334466, 0.5);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffffee, 1);
sunLight.position.set(50, 50, 50);
scene.add(sunLight);

// Point light for arrow glow
const arrowLight = new THREE.PointLight(0xff6600, 2, 20);
arrowLight.position.set(0, 0, 0);
scene.add(arrowLight);

// =============================================
// Target System (Blue Spheres)
// =============================================
function createTarget() {
    // Random size (smaller = harder = more points)
    const size = CONFIG.TARGET_MIN_SIZE + Math.random() * (CONFIG.TARGET_MAX_SIZE - CONFIG.TARGET_MIN_SIZE);

    // Random position in 360° around player
    const distance = CONFIG.TARGET_DISTANCE_MIN + Math.random() * (CONFIG.TARGET_DISTANCE_MAX - CONFIG.TARGET_DISTANCE_MIN);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.6 + Math.PI * 0.2; // Not too high/low

    const x = distance * Math.sin(phi) * Math.cos(theta);
    const y = distance * Math.cos(phi) - 10; // Center around player height
    const z = distance * Math.sin(phi) * Math.sin(theta);

    // Create glowing blue sphere
    const geometry = new THREE.SphereGeometry(size, 32, 32);
    const material = new THREE.MeshStandardMaterial({
        color: 0x00aaff,
        emissive: 0x0066cc,
        emissiveIntensity: 0.5,
        metalness: 0.3,
        roughness: 0.2
    });

    const target = new THREE.Mesh(geometry, material);
    target.position.set(x, y, z);

    // Glow effect
    const glowGeometry = new THREE.SphereGeometry(size * 1.3, 16, 16);
    const glowMaterial = new THREE.MeshBasicMaterial({
        color: 0x00aaff,
        transparent: true,
        opacity: 0.2
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    target.add(glow);

    // Store metadata
    target.userData = {
        size: size,
        points: Math.floor((CONFIG.TARGET_MAX_SIZE - size + CONFIG.TARGET_MIN_SIZE) * 100), // Smaller = more points
        hit: false,
        floatOffset: Math.random() * Math.PI * 2
    };

    scene.add(target);
    targets.push(target);

    return target;
}

// Create initial targets
for (let i = 0; i < CONFIG.TARGET_COUNT; i++) {
    createTarget();
}

// =============================================
// Fire Arrow System
// =============================================
function createArrow() {
    const arrowGroup = new THREE.Group();

    // Arrow shaft
    const shaftGeometry = new THREE.CylinderGeometry(0.05, 0.05, 2, 8);
    const shaftMaterial = new THREE.MeshStandardMaterial({
        color: 0x8B4513,
        roughness: 0.8
    });
    const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
    shaft.rotation.x = Math.PI / 2;
    arrowGroup.add(shaft);

    // Arrow head
    const headGeometry = new THREE.ConeGeometry(0.15, 0.4, 8);
    const headMaterial = new THREE.MeshStandardMaterial({
        color: 0x888888,
        metalness: 0.8,
        roughness: 0.2
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.rotation.x = -Math.PI / 2;
    head.position.z = -1.2;
    arrowGroup.add(head);

    // Fire particles
    const fireGeometry = new THREE.BufferGeometry();
    const fireCount = 50;
    const firePositions = new Float32Array(fireCount * 3);
    const fireColors = new Float32Array(fireCount * 3);

    for (let i = 0; i < fireCount; i++) {
        firePositions[i * 3] = (Math.random() - 0.5) * 0.3;
        firePositions[i * 3 + 1] = (Math.random() - 0.5) * 0.3;
        firePositions[i * 3 + 2] = Math.random() * 1.5 + 0.5;

        // Orange to yellow gradient
        const t = Math.random();
        fireColors[i * 3] = 1;
        fireColors[i * 3 + 1] = 0.3 + t * 0.5;
        fireColors[i * 3 + 2] = t * 0.2;
    }

    fireGeometry.setAttribute('position', new THREE.BufferAttribute(firePositions, 3));
    fireGeometry.setAttribute('color', new THREE.BufferAttribute(fireColors, 3));

    const fireMaterial = new THREE.PointsMaterial({
        size: 0.15,
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });

    const fire = new THREE.Points(fireGeometry, fireMaterial);
    arrowGroup.add(fire);
    arrowGroup.userData.fire = fire;

    return arrowGroup;
}

// Active arrow (the one being aimed)
let activeArrow = null;

function showArrow() {
    if (!activeArrow) {
        activeArrow = createArrow();
        scene.add(activeArrow);
    }
    activeArrow.visible = true;
}

function hideArrow() {
    if (activeArrow) {
        activeArrow.visible = false;
    }
}

function shootArrow() {
    if (!activeArrow || !arrowReady) return;

    // Create a new arrow for flight
    const flyingArrow = createArrow();
    flyingArrow.position.copy(activeArrow.position);
    flyingArrow.quaternion.copy(activeArrow.quaternion);

    // Direction from camera
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(camera.quaternion);

    flyingArrow.userData.velocity = direction.multiplyScalar(CONFIG.ARROW_SPEED);
    flyingArrow.userData.alive = true;
    flyingArrow.userData.lifetime = 0;

    scene.add(flyingArrow);
    arrows.push(flyingArrow);

    // Reset draw state
    arrowReady = false;
    isDrawingArrow = false;
    hideArrow();
}

// =============================================
// Explosion Particles
// =============================================
function createExplosion(position, color = 0xff6600) {
    const particleCount = 30;

    for (let i = 0; i < particleCount; i++) {
        const geometry = new THREE.SphereGeometry(0.1 + Math.random() * 0.2, 8, 8);
        const material = new THREE.MeshBasicMaterial({
            color: color,
            transparent: true,
            opacity: 1
        });
        const particle = new THREE.Mesh(geometry, material);
        particle.position.copy(position);

        // Random velocity
        const velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            (Math.random() - 0.5) * 2,
            (Math.random() - 0.5) * 2
        );

        particle.userData = {
            velocity: velocity,
            lifetime: 0,
            maxLife: 1 + Math.random()
        };

        scene.add(particle);
        particles.push(particle);
    }
}

// =============================================
// Collision Detection
// =============================================
function checkCollisions() {
    arrows.forEach((arrow, arrowIndex) => {
        if (!arrow.userData.alive) return;

        targets.forEach((target, targetIndex) => {
            if (target.userData.hit) return;

            const distance = arrow.position.distanceTo(target.position);
            const hitRadius = target.userData.size + 0.5;

            if (distance < hitRadius) {
                // Hit!
                target.userData.hit = true;
                arrow.userData.alive = false;

                // Add score
                const points = target.userData.points * combo;
                score += points;
                combo = Math.min(combo + 1, 10);
                updateHUD();

                // Explosion effect
                createExplosion(target.position, 0x00aaff);
                createExplosion(target.position, 0xff6600);

                // Remove target and create new one
                scene.remove(target);
                targets.splice(targetIndex, 1);
                setTimeout(() => createTarget(), 1000);

                // Remove arrow
                scene.remove(arrow);
                arrows.splice(arrowIndex, 1);
            }
        });
    });
}

// =============================================
// UI Updates
// =============================================
function updateHUD() {
    document.getElementById('score').textContent = score;
    document.getElementById('combo').textContent = 'x' + combo;
}

// =============================================
// MediaPipe Hand Tracking
// =============================================
const videoElement = document.getElementById('video-input');
const handCanvas = document.getElementById('hand-canvas');
const handCtx = handCanvas.getContext('2d');
handCanvas.width = 640;
handCanvas.height = 480;

// Hand connections for drawing
const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [0, 9], [9, 10], [10, 11], [11, 12],
    [0, 13], [13, 14], [14, 15], [15, 16],
    [0, 17], [17, 18], [18, 19], [19, 20],
    [5, 9], [9, 13], [13, 17]
];

function drawHands(handsData) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);

    if (!handsData || handsData.length === 0) return;

    handsData.forEach((landmarks, handIndex) => {
        // Different colors for left/right
        const isLeft = handIndex === 0 && leftHand;
        const color = isLeft ? '#00ff00' : '#ff6600';

        // Draw connections
        handCtx.strokeStyle = color;
        handCtx.lineWidth = 3;
        handCtx.shadowColor = color;
        handCtx.shadowBlur = 10;

        HAND_CONNECTIONS.forEach(([start, end]) => {
            handCtx.beginPath();
            handCtx.moveTo(landmarks[start].x * handCanvas.width, landmarks[start].y * handCanvas.height);
            handCtx.lineTo(landmarks[end].x * handCanvas.width, landmarks[end].y * handCanvas.height);
            handCtx.stroke();
        });

        // Draw points
        landmarks.forEach((lm, i) => {
            handCtx.beginPath();
            const size = [4, 8, 12, 16, 20].includes(i) ? 8 : 5;
            handCtx.arc(lm.x * handCanvas.width, lm.y * handCanvas.height, size, 0, Math.PI * 2);
            handCtx.fillStyle = [4, 8, 12, 16, 20].includes(i) ? '#ffffff' : color;
            handCtx.fill();
        });
    });

    handCtx.shadowBlur = 0;
}

function isHandOpen(landmarks) {
    // Check if fingers are extended
    let extendedFingers = 0;
    const tips = [8, 12, 16, 20];
    const pips = [6, 10, 14, 18];

    tips.forEach((tip, i) => {
        if (landmarks[tip].y < landmarks[pips[i]].y) {
            extendedFingers++;
        }
    });

    return extendedFingers >= 3;
}

function onResults(results) {
    document.getElementById('loading').style.opacity = 0;
    setTimeout(() => {
        document.getElementById('loading').style.display = 'none';
    }, 500);

    leftHand = null;
    rightHand = null;

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const hands = results.multiHandLandmarks;
        const handedness = results.multiHandedness;

        hands.forEach((landmarks, i) => {
            const label = handedness[i].label;

            // MediaPipe mirrors, so "Right" in video is actually left hand
            if (label === 'Right') {
                leftHand = landmarks;
            } else {
                rightHand = landmarks;
            }
        });

        drawHands(hands);

        // Left hand controls camera/aim
        if (leftHand) {
            const palmCenter = leftHand[9]; // Middle finger base

            // Map hand position to camera rotation (inverted X for natural movement)
            const targetYaw = -(palmCenter.x - 0.5) * Math.PI * CONFIG.LOOK_SENSITIVITY;
            const targetPitch = (palmCenter.y - 0.5) * Math.PI * 0.4 * CONFIG.LOOK_SENSITIVITY;

            // Smooth interpolation (lower = smoother)
            cameraYaw += (targetYaw - cameraYaw) * 0.05;
            cameraPitch += (targetPitch - cameraPitch) * 0.05;

            // Clamp pitch
            cameraPitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, cameraPitch));
        }

        // Right hand controls shooting
        if (rightHand) {
            const currentlyOpen = isHandOpen(rightHand);

            if (!currentlyOpen) {
                // Fist = drawing arrow
                isDrawingArrow = true;
                arrowReady = true;
                showArrow();
            } else if (currentlyOpen && !wasRightHandOpen && arrowReady) {
                // Just opened hand = shoot!
                shootArrow();
            }

            wasRightHandOpen = currentlyOpen;
        } else {
            // No right hand
            wasRightHandOpen = false;
            if (isDrawingArrow) {
                // Hand disappeared while drawing
                hideArrow();
                isDrawingArrow = false;
                arrowReady = false;
            }
        }
    } else {
        drawHands([]);
    }
}

const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.5
});

hands.onResults(onResults);

// Mobile-friendly camera setup with front camera
async function startCamera() {
    try {
        // Request camera with front-facing preference for mobile
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: 'user', // Front camera
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });

        videoElement.srcObject = stream;
        await videoElement.play();

        console.log('Camera started successfully');

        // Start MediaPipe processing
        async function processFrame() {
            if (videoElement.readyState >= 2) {
                await hands.send({ image: videoElement });
            }
            requestAnimationFrame(processFrame);
        }

        processFrame();

    } catch (error) {
        console.error('Camera error:', error);
        document.getElementById('loading').innerHTML = `
            <h1 style="color: #ff3333;">📷 Camera Error</h1>
            <p style="color: #fff;">Please allow camera access and refresh</p>
            <p style="color: #888; font-size: 14px;">${error.message}</p>
        `;
    }
}

// Start camera when page loads
startCamera();

// =============================================
// Animation Loop
// =============================================
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const dt = clock.getDelta();
    const time = clock.getElapsedTime();

    // Update camera rotation
    camera.rotation.order = 'YXZ';
    camera.rotation.y = cameraYaw;
    camera.rotation.x = -cameraPitch;

    // Update arrow light position
    arrowLight.position.set(0, 0, -3).applyQuaternion(camera.quaternion);

    // Update active arrow position (follows camera)
    if (activeArrow && activeArrow.visible) {
        activeArrow.position.set(0.3, -0.3, -2);
        activeArrow.position.applyQuaternion(camera.quaternion);
        activeArrow.quaternion.copy(camera.quaternion);

        // Animate fire
        const firePositions = activeArrow.userData.fire.geometry.attributes.position.array;
        for (let i = 0; i < firePositions.length; i += 3) {
            firePositions[i + 2] += dt * 2;
            if (firePositions[i + 2] > 2) {
                firePositions[i + 2] = 0.5;
            }
        }
        activeArrow.userData.fire.geometry.attributes.position.needsUpdate = true;
    }

    // Update flying arrows
    arrows.forEach((arrow, index) => {
        if (arrow.userData.alive) {
            arrow.position.add(arrow.userData.velocity);
            arrow.userData.lifetime += dt;

            // Animate fire trail
            const firePositions = arrow.userData.fire.geometry.attributes.position.array;
            for (let i = 0; i < firePositions.length; i += 3) {
                firePositions[i + 2] += dt * 3;
                if (firePositions[i + 2] > 2) {
                    firePositions[i + 2] = 0.5;
                }
            }
            arrow.userData.fire.geometry.attributes.position.needsUpdate = true;

            // Remove if too far or old
            if (arrow.userData.lifetime > 5 || arrow.position.length() > 150) {
                scene.remove(arrow);
                arrows.splice(index, 1);
                combo = 1; // Reset combo on miss
                updateHUD();
            }
        }
    });

    // Update targets (floating animation)
    targets.forEach(target => {
        target.position.y += Math.sin(time * 2 + target.userData.floatOffset) * 0.01;
    });

    // Update explosion particles
    particles.forEach((particle, index) => {
        particle.position.add(particle.userData.velocity.clone().multiplyScalar(dt * 2));
        particle.userData.velocity.y -= dt * 2; // Gravity
        particle.userData.lifetime += dt;

        const life = particle.userData.lifetime / particle.userData.maxLife;
        particle.material.opacity = 1 - life;
        particle.scale.setScalar(1 - life * 0.5);

        if (particle.userData.lifetime > particle.userData.maxLife) {
            scene.remove(particle);
            particles.splice(index, 1);
        }
    });

    // Check collisions
    checkCollisions();

    renderer.render(scene, camera);
}

animate();

// =============================================
// Window Resize
// =============================================
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// =============================================
// Initial HUD
// =============================================
updateHUD();

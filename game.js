(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const speedLabel = document.getElementById('speed');
  const stateLabel = document.getElementById('state');

  const world = {
    gravity: 2000,
    roadY: 410,
    rampStart: 360,
    rampWidth: 160,
    rampHeight: 90,
    roadColor: '#516272',
    skyColor: '#d9e5ef'
  };

  const bike = {
    x: 180,
    y: world.roadY,
    vy: 0,
    speed: 240,
    minSpeed: 120,
    maxSpeed: 420,
    accel: 360,
    drag: 120,
    wheelR: 16,
    wheelBase: 58,
    bodyW: 78,
    bodyH: 18,
    onGround: true,
    rotation: 0
  };

  const input = {
    throttle: false,
    brake: false,
    hop: false,
    audioReady: false
  };

  let worldOffset = 0;
  let lastTime = 0;

  const audio = {
    ctx: null,
    engineOsc: null,
    engineGain: null
  };

  function setupAudio() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') {
        audio.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioContextImpl = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextImpl) {
      return;
    }

    audio.ctx = new AudioContextImpl();
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineGain = audio.ctx.createGain();

    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 90;
    audio.engineGain.gain.value = 0.0001;

    const lowPass = audio.ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 800;

    audio.engineOsc.connect(lowPass);
    lowPass.connect(audio.engineGain);
    audio.engineGain.connect(audio.ctx.destination);
    audio.engineOsc.start();

    input.audioReady = true;
  }

  function playTone(freq, duration, volume) {
    if (!audio.ctx) {
      return;
    }
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.frequency.value = freq;
    osc.type = 'triangle';
    gain.gain.value = volume;

    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();

    const now = audio.ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.stop(now + duration);
  }

  function getRampHeightAt(worldX) {
    const localX = ((worldX % 1000) + 1000) % 1000;
    if (localX < world.rampStart || localX > world.rampStart + world.rampWidth) {
      return 0;
    }
    const t = (localX - world.rampStart) / world.rampWidth;
    return t * world.rampHeight;
  }

  function getGroundY(worldX) {
    return world.roadY - getRampHeightAt(worldX);
  }

  function update(dt) {
    const prevGround = bike.onGround;

    if (input.throttle) {
      bike.speed += bike.accel * dt;
    }
    if (input.brake) {
      bike.speed -= bike.accel * dt;
    }
    if (!input.throttle && !input.brake) {
      if (bike.speed > 260) {
        bike.speed -= bike.drag * dt;
      } else {
        bike.speed += bike.drag * 0.25 * dt;
      }
    }
    bike.speed = Math.max(bike.minSpeed, Math.min(bike.maxSpeed, bike.speed));

    worldOffset += bike.speed * dt;
    const wheelFrontWorld = worldOffset + bike.x + bike.wheelBase * 0.5;
    const wheelBackWorld = worldOffset + bike.x - bike.wheelBase * 0.5;
    const groundFront = getGroundY(wheelFrontWorld);
    const groundBack = getGroundY(wheelBackWorld);
    const targetRotation = Math.atan2(groundBack - groundFront, bike.wheelBase);
    bike.rotation += (targetRotation - bike.rotation) * Math.min(1, dt * 10);

    const centerGroundY = getGroundY(worldOffset + bike.x);

    if (bike.onGround && input.hop) {
      bike.vy = -420;
      bike.onGround = false;
      playTone(380, 0.11, 0.04);
    }

    if (!bike.onGround) {
      bike.vy += world.gravity * dt;
      bike.y += bike.vy * dt;
    }

    if (bike.y >= centerGroundY) {
      if (!bike.onGround && bike.vy > 260) {
        playTone(220, 0.1, 0.05);
      }
      bike.y = centerGroundY;
      bike.vy = 0;
      bike.onGround = true;
    } else {
      bike.onGround = false;
    }

    if (prevGround && !bike.onGround && getRampHeightAt(worldOffset + bike.x) > 0) {
      bike.vy -= 180;
    }

    speedLabel.textContent = Math.round(bike.speed).toString();
    stateLabel.textContent = bike.onGround ? 'земля' : 'воздух';

    if (input.audioReady && audio.engineGain && audio.engineOsc) {
      const gainTarget = 0.02 + ((bike.speed - bike.minSpeed) / (bike.maxSpeed - bike.minSpeed)) * 0.05;
      const freqTarget = 80 + ((bike.speed - bike.minSpeed) / (bike.maxSpeed - bike.minSpeed)) * 70;
      audio.engineGain.gain.setTargetAtTime(gainTarget, audio.ctx.currentTime, 0.08);
      audio.engineOsc.frequency.setTargetAtTime(freqTarget, audio.ctx.currentTime, 0.08);
    }

    input.hop = false;
  }

  function drawRoadSegment(startX) {
    ctx.fillStyle = world.roadColor;
    ctx.fillRect(startX, world.roadY, 1000, canvas.height - world.roadY + 30);

    ctx.fillStyle = '#6f8597';
    ctx.fillRect(startX, world.roadY - 8, 1000, 8);

    const rampX = startX + world.rampStart;
    ctx.fillStyle = '#405463';
    ctx.beginPath();
    ctx.moveTo(rampX, world.roadY);
    ctx.lineTo(rampX + world.rampWidth, world.roadY);
    ctx.lineTo(rampX + world.rampWidth, world.roadY - world.rampHeight);
    ctx.closePath();
    ctx.fill();
  }

  function drawBike() {
    ctx.save();
    ctx.translate(bike.x, bike.y - bike.wheelR);
    ctx.rotate(bike.rotation);

    const backX = -bike.wheelBase * 0.5;
    const frontX = bike.wheelBase * 0.5;

    ctx.fillStyle = '#223544';
    ctx.beginPath();
    ctx.arc(backX, 0, bike.wheelR, 0, Math.PI * 2);
    ctx.arc(frontX, 0, bike.wheelR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2f6b7a';
    ctx.fillRect(-bike.bodyW * 0.5, -bike.bodyH - 6, bike.bodyW, bike.bodyH);
    ctx.fillStyle = '#7c9bb2';
    ctx.fillRect(-5, -bike.bodyH - 12, 26, 8);

    ctx.strokeStyle = '#2c3e4d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(backX, 0);
    ctx.lineTo(0, -bike.bodyH - 2);
    ctx.lineTo(frontX, 0);
    ctx.stroke();

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, world.skyColor);
    gradient.addColorStop(1, '#eaf1f7');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const shift = worldOffset % 1000;
    drawRoadSegment(-shift);
    drawRoadSegment(1000 - shift);

    drawBike();
  }

  function frame(ts) {
    if (!lastTime) {
      lastTime = ts;
    }
    const dtRaw = (ts - lastTime) / 1000;
    const dt = Math.min(0.033, dtRaw);
    lastTime = ts;

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function setPress(button, key, pressed) {
    input[key] = pressed;
    if (pressed) {
      setupAudio();
    }
    button.classList.toggle('active', pressed);
  }

  document.addEventListener('keydown', (event) => {
    if (event.repeat) {
      return;
    }
    if (event.code === 'ArrowRight') {
      setPress(document.getElementById('throttleBtn'), 'throttle', true);
    }
    if (event.code === 'ArrowLeft') {
      setPress(document.getElementById('brakeBtn'), 'brake', true);
    }
    if (event.code === 'Space') {
      input.hop = true;
      setupAudio();
      event.preventDefault();
    }
  });

  document.addEventListener('keyup', (event) => {
    if (event.code === 'ArrowRight') {
      setPress(document.getElementById('throttleBtn'), 'throttle', false);
    }
    if (event.code === 'ArrowLeft') {
      setPress(document.getElementById('brakeBtn'), 'brake', false);
    }
  });

  function bindTouch(buttonId, key) {
    const button = document.getElementById(buttonId);
    const down = (event) => {
      event.preventDefault();
      setPress(button, key, true);
    };
    const up = (event) => {
      event.preventDefault();
      setPress(button, key, false);
    };

    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  }

  bindTouch('throttleBtn', 'throttle');
  bindTouch('brakeBtn', 'brake');

  canvas.addEventListener('pointerdown', () => {
    input.hop = true;
    setupAudio();
  });

  requestAnimationFrame(frame);
})();

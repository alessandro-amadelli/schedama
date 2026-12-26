/*
Snow effect for the holidays: calm flakes fall behind the page and the snow slowly settles
on the elements with the "data-snow" attribute.
*/

function startSnow() {
    // From 8 December to 6 January. The date is checked in the browser (not in Django) because
    // the service worker keeps some pages in cache until the next deploy
    const today = new Date();
    const isDecember = today.getMonth() == 11 && today.getDate() >= 8;
    const isJanuary = today.getMonth() == 0 && today.getDate() <= 6;
    if (!isDecember && !isJanuary) {
        return;
    }

    const canvas = document.createElement("canvas");
    canvas.className = "snow-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);

    const ledges = [...document.querySelectorAll("[data-snow]")];
    ledges.forEach(addSnowCap);

    const startFlakes = createSnowfall(canvas, ledges);
    const btnSnow = document.querySelector("#snowToggle");

    const setSnow = (active) => {
        document.body.classList.toggle("snowing", active);
        btnSnow.setAttribute("aria-pressed", active);
        if (active) {
            startFlakes();
        }
    };

    btnSnow.hidden = false;
    btnSnow.addEventListener("click", () => {
        const active = !document.body.classList.contains("snowing");
        localStorage.setItem("snow", active ? "on" : "off");
        setSnow(active);
    });

    // Last choice of the user, otherwise off only for those who have asked their device for less motion
    const savedChoice = localStorage.getItem("snow");
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSnow(savedChoice ? savedChoice == "on" : !lessMotion);
}


function createSnowfall(canvas, ledges) {
    // Prepares the falling flakes and returns the function that starts them
    const ctx = canvas.getContext("2d");
    const random = (min, max) => min + Math.random() * (max - min);
    const sprites = { dark: createFlakeSprite(true), light: createFlakeSprite(false) };
    let width = 0;
    let height = 0;
    let flakes = [];
    let lastFrame = 0;
    let time = 0;
    let running = false;

    const newFlake = (y) => {
        // The nearest flakes are bigger, brighter and faster
        const depth = Math.pow(Math.random(), 1.5);
        return {
            x: random(-10, width + 10),
            y: y,
            radius: 1.8 + depth * 2.8,
            speed: 12 + depth * 14,
            alpha: .45 + depth * .5,
            drift: random(-2, 4),
            swing: random(6, 18),
            swingTime: random(6, 12),
            swingStart: random(0, Math.PI * 2),
        };
    };

    const resize = () => {
        // On phones the resize event is also triggered by the address bar: nothing to do in that case
        if (canvas.clientWidth == width && canvas.clientHeight == height) {
            return;
        }
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        const total = Math.min(Math.round(width * height / 3900), 180);
        flakes = Array.from({ length: total }, () => newFlake(random(-10, height)));
    };
    window.addEventListener("resize", resize);
    resize();

    const draw = (now) => {
        // When the snow is turned off, the flakes keep falling until the canvas has faded out
        if (!document.body.classList.contains("snowing") && getComputedStyle(canvas).opacity == 0) {
            running = false;
            return;
        }
        requestAnimationFrame(draw);

        // At most 60 frames per second, and still while a modal is open (the page behind it is blurred)
        if (now - lastFrame < 15 || document.body.classList.contains("modal-open")) {
            return;
        }
        const seconds = Math.min((now - lastFrame) / 1000, .05);
        lastFrame = now;
        time += seconds;

        const isDark = document.body.classList.contains("dark-mode");
        ctx.clearRect(0, 0, width, height);
        flakes.forEach((flake, i) => {
            flake.y += flake.speed * seconds;
            flake.x += flake.drift * seconds;
            if (flake.y > height + 12) {
                flakes[i] = newFlake(random(-40, -10));
                return;
            }
            const x = flake.x + Math.sin(time / flake.swingTime * Math.PI * 2 + flake.swingStart) * flake.swing;
            const size = flake.radius * (isDark ? 1.25 : 1.75);
            ctx.globalAlpha = Math.min(flake.alpha + (isDark ? 0 : .15), 1);
            ctx.drawImage(isDark ? sprites.dark : sprites.light, x - size, flake.y - size, size * 2, size * 2);
        });

        // No flakes under the boxes: some of them are semi-transparent and the text must stay easy to read
        ledges.forEach((ledge) => {
            const box = ledge.getBoundingClientRect();
            ctx.clearRect(box.left, box.top, box.width, box.height);
        });
    };

    return () => {
        if (!running) {
            running = true;
            requestAnimationFrame(draw);
        }
    };
}


function createFlakeSprite(isDark) {
    // Soft flake drawn only once. In the light theme it has a soft shadow, to be visible on a light background
    const sprite = document.createElement("canvas");
    sprite.width = 64;
    sprite.height = 64;
    const ctx = sprite.getContext("2d");

    if (!isDark) {
        const shadow = ctx.createRadialGradient(32, 36, 6, 32, 36, 28);
        shadow.addColorStop(0, "rgba(70, 120, 150, .34)");
        shadow.addColorStop(1, "rgba(70, 120, 150, 0)");
        ctx.fillStyle = shadow;
        ctx.fillRect(0, 0, 64, 64);
    }

    const flake = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    flake.addColorStop(0, "rgba(255, 255, 255, 1)");
    flake.addColorStop(isDark ? .45 : .42, "rgba(255, 255, 255, .97)");
    flake.addColorStop(isDark ? 1 : .68, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = flake;
    ctx.fillRect(0, 0, 64, 64);

    return sprite;
}


function addSnowCap(ledge, index) {
    // Snow settled on the top edge of a box: the shape is drawn here, the growth is a CSS animation
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.classList.add("snow-cap");
    svg.setAttribute("aria-hidden", "true");
    svg.append(path);
    ledge.append(svg);

    const seed = index * 2.1 + 1;
    const baseline = 14;

    // Called at the beginning and every time the size of the box changes
    new ResizeObserver(() => {
        const radius = parseFloat(getComputedStyle(ledge).borderTopLeftRadius) || 0;
        const inset = Math.max(radius * .7, 4);
        const width = ledge.offsetWidth - inset * 2;
        if (width <= 0) {
            return;
        }

        // Height of the snow: gentle waves that go down to zero at both ends
        const snowHeight = (x) => {
            const edge = Math.min(x, width - x, 44) / 44;
            const waves = 6.4 + 2.4 * Math.sin(x * .019 + seed) + 1.5 * Math.sin(x * .047 + seed * 2.3);
            return edge * edge * (3 - 2 * edge) * waves;
        };
        const top = [];
        const bottom = [];
        for (let step = 0; step <= 80; step++) {
            const x = width * step / 80;
            top.push(`${x.toFixed(1)} ${(baseline - snowHeight(x)).toFixed(1)}`);
            bottom.unshift(`${x.toFixed(1)} ${(baseline + 1 + snowHeight(x) * .16).toFixed(1)}`);
        }
        path.setAttribute("d", `M${top.join("L")}L${bottom.join("L")}Z`);

        svg.style.width = `${width}px`;
        svg.style.left = `${inset - ledge.clientLeft}px`;
        svg.style.top = `${-baseline - ledge.clientTop}px`;
    }).observe(ledge);
}

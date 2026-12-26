// Limits (same values used by the server in forms.py)
const TOTAL_STEPS = 4;
const SUMMARY_STEP = "5";
const MAX_DATES = 30;
const PASSWORD_MIN_LENGTH = 8;
const DURATION_PRESETS = ["30", "60", "120", "180", "1440"];

// Data entered in the wizard that is not stored in a single input
let selectedDates = [];
let participantNames = [];


document.addEventListener('DOMContentLoaded', () => {
    // Create event button (summary step)
    document.querySelector("#btnSaveEvent").onclick = () => {
        sendEventToServer();
    };

    // A date is added as soon as it is picked
    document.querySelector("#dateInp").addEventListener('change', () => {
        if (addDate()) {
            saveLocally();
        }
    });

    // Participants: added with the + button, with Enter or when leaving the field
    const participantInp = document.querySelector("#participantInp");
    document.querySelector("#btnAddParticipant").addEventListener('click', () => {
        createNewParticipant();
    });
    participantInp.addEventListener('keydown', (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            createNewParticipant();
        }
    });
    participantInp.addEventListener('change', () => {
        createNewParticipant();
    });

    // Event data is saved locally at every change
    document.querySelectorAll("#wizard input, #wizard textarea").forEach((item) => {
        item.addEventListener('change', saveLocally);
    });

    // Errors on required fields disappear as soon as the user types
    document.querySelectorAll("#eventTitle, #eventAuthor, #eventPassword1, #eventPassword2").forEach((input) => {
        input.addEventListener('input', () => {
            setInvalid(input, false);
        });
    });

    // Description character counter
    document.querySelector("#eventDescription").addEventListener('input', updateCharCount);

    // Duration
    document.querySelectorAll(".duration-chip").forEach((chip) => {
        chip.addEventListener('click', () => {
            selectDuration(chip.dataset.minutes);
            saveLocally();
        });
    });
    document.querySelectorAll("#durationCustom input").forEach((input) => {
        input.addEventListener('input', refreshDurationErrors);
    });

    // Themes
    document.querySelectorAll(".theme-tile:not(.theme-more)").forEach((tile) => {
        tile.addEventListener('click', () => {
            selectEventTheme(tile);
            saveLocally();
        });
    });
    document.querySelector("#btnMoreThemes").addEventListener('click', showAllThemes);

    // Step navigation
    document.querySelectorAll(".wizard-next").forEach((btn) => {
        btn.addEventListener('click', () => {
            const currentStep = btn.closest(".step-card").dataset.step;
            if (validateStep(currentStep)) {
                activateStep(btn.dataset.step);
            } else {
                focusFirstInvalid(currentStep);
            }
        });
    });
    document.querySelectorAll(".wizard-back").forEach((btn) => {
        btn.addEventListener('click', () => {
            activateStep(btn.dataset.step);
        });
    });
    document.querySelectorAll(".wizard-step").forEach((btn) => {
        btn.addEventListener('click', () => {
            activateStep(btn.dataset.step);
        });
    });

    // Enter in a single line field moves to the next step
    document.querySelectorAll("#eventTitle, #eventLocation, #eventParking, #eventAuthor").forEach((input) => {
        input.addEventListener('keydown', (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                input.closest(".step-card").querySelector(".wizard-next").click();
            }
        });
    });

    // "Edit" buttons in the summary
    document.querySelector("#eventSummary").addEventListener('click', (e) => {
        const btn = e.target.closest("[data-edit-step]");
        if (btn) {
            activateStep(btn.dataset.editStep);
        }
    });

    // Private event and participant permissions
    document.querySelector("#checkPrivateEvent").addEventListener('change', togglePswVisibility);
    document.querySelectorAll("#settingsRow input[type='checkbox']").forEach((element) => {
        element.addEventListener('change', updatePermissionDescriptions);
    });

    // Initial state
    updateCharCount();
    selectDuration("60");
    renderDates();
    renderParticipants();
    updatePermissionDescriptions();
    togglePswVisibility();
    updateProgress("1");

    // Check if a local, unsaved event is available
    if (localStorage.getItem("unsavedEvent")) {
        setTimeout(() => {
            showModalRestoreData();
        }, 500);
    }
});


function showModalRestoreData() {
    document.querySelector("#btnRestoreData").onclick = () => {restorePreviousData();};
    document.querySelector("#btnClearData").onclick = () => {clearPreviousData();};
    const modal = new bootstrap.Modal(document.querySelector("#modalRestoreData"));
    modal.show();
}


function restorePreviousData() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem("unsavedEvent"));
    } catch (e) {
        saved = null;
    }
    if (!saved) {
        activateStep("1");
        return false;
    }

    // Step 1: what
    document.querySelector("#eventTitle").value = saved.title || "";
    document.querySelector("#eventDescription").value = saved.description || "";
    updateCharCount();

    // Step 2: when
    selectedDates = Array.isArray(saved.dates) ? [...new Set(saved.dates.filter(Boolean))].sort() : [];
    renderDates();
    const duration = parseInt(saved.duration) || 60;
    if (DURATION_PRESETS.includes(String(duration))) {
        selectDuration(String(duration));
    } else {
        setDurationInputs(duration);
        selectDuration("custom");
    }

    // Step 3: where (drafts saved by the old wizard could have text with location disabled)
    document.querySelector("#eventLocation").value = saved.has_location === false ? "" : (saved.location || "");
    document.querySelector("#eventParking").value = saved.has_parking === false ? "" : (saved.parking || "");

    // Step 4: details
    document.querySelector("#eventAuthor").value = saved.author || "";
    document.querySelectorAll(".theme-tile[data-theme]").forEach((tile) => {
        if (tile.dataset.theme === saved.event_theme) {
            selectEventTheme(tile);
        }
    });
    participantNames = Array.isArray(saved.participants)
        ? saved.participants.map((p) => String(p.name || "").trim()).filter(Boolean)
        : [];
    renderParticipants();
    if (saved.settings) {
        document.querySelector("#checkAddParticipant").checked = !!saved.settings.add_participant;
        document.querySelector("#checkEditParticipant").checked = !!saved.settings.edit_participant;
        document.querySelector("#checkRemoveParticipant").checked = !!saved.settings.remove_participant;
    }
    document.querySelector("#checkPrivateEvent").checked = !!saved.private_event;
    updatePermissionDescriptions();
    togglePswVisibility();

    // Going to the first step with missing required data (passwords are never saved locally)
    let step = SUMMARY_STEP;
    if (!document.querySelector("#eventTitle").value.trim()) {
        step = "1";
    } else if (selectedDates.length === 0) {
        step = "2";
    } else if (!document.querySelector("#eventAuthor").value.trim() || saved.private_event) {
        step = "4";
    }
    activateStep(step);
}


function clearPreviousData() {
    localStorage.removeItem("unsavedEvent");
}


function setStepStatus(step, status) {
    const stepButton = document.querySelector(`.wizard-step[data-step="${step}"]`);
    if (!stepButton) {
        return;
    }
    stepButton.classList.toggle("complete", status === "complete");
    stepButton.classList.toggle("error", status === "error");
}


function activateStep(step) {
    step = String(step);
    let stepCard = document.querySelector(`.step-card[data-step="${step}"]`);
    if (!stepCard) {
        step = "1";
        stepCard = document.querySelector('.step-card[data-step="1"]');
    }

    const activeCard = document.querySelector(".step-card.active");
    if (activeCard && activeCard !== stepCard) {
        activeCard.classList.remove("active");
        activeCard.classList.add("exiting");
        activeCard.addEventListener("animationend", function handler() {
            activeCard.classList.remove("exiting");
            activeCard.classList.add("d-none");
            activeCard.removeEventListener('animationend', handler);
        });
    }

    stepCard.classList.add("active");
    stepCard.classList.remove("d-none", "exiting");

    document.querySelectorAll(".wizard-step").forEach((btn) => {
        const isCurrent = btn.dataset.step === step;
        btn.classList.toggle("active", isCurrent);
        if (isCurrent) {
            btn.setAttribute("aria-current", "step");
        } else {
            btn.removeAttribute("aria-current");
        }
    });

    if (step === SUMMARY_STEP) {
        validateEvent();
        renderSummary();
    }
    updateProgress(step);

    // On small screens the top of the new step may be out of view
    const progress = document.querySelector(".wizard-progress");
    const top = progress.getBoundingClientRect().top;
    if (top < 0) {
        window.scrollTo({ top: window.scrollY + top - 80, behavior: "smooth" });
    }
}


function updateProgress(step) {
    const text = document.querySelector("#wizardProgressText");
    if (String(step) === SUMMARY_STEP) {
        text.innerText = gettext("Summary");
        return;
    }
    const label = document.querySelector(`.wizard-step[data-step="${step}"] .wizard-step-label`).innerText.trim();
    text.innerText = interpolate(gettext("Step %s of %s"), [step, TOTAL_STEPS]) + " · " + label;
}


function focusFirstInvalid(step) {
    const invalid = document.querySelector(`.step-card[data-step="${step}"] .is-invalid`);
    if (invalid) {
        invalid.focus({ preventScroll: true });
        invalid.scrollIntoView({ behavior: "smooth", block: "center" });
    }
}


function updatePermissionDescriptions() {
    [
        ["#checkAddParticipant", "#whoCanAdd"],
        ["#checkEditParticipant", "#whoCanEdit"],
        ["#checkRemoveParticipant", "#whoCanRemove"],
    ].forEach(([checkSelector, textSelector]) => {
        const isOpen = document.querySelector(checkSelector).checked;
        const textElement = document.querySelector(textSelector);
        textElement.innerHTML = `<i class="fa-solid fa-${isOpen ? "lock-open" : "lock"}" aria-hidden="true"></i> `
            + (isOpen ? gettext("Anyone") : gettext("Administrator only"));
        textElement.classList.toggle("permission-open", isOpen);
    });
}


function selectEventTheme(tile) {
    if (!tile) {
        return false;
    }
    document.querySelectorAll(".theme-tile").forEach((element) => {
        element.classList.remove("theme-selected");
        if (!element.classList.contains("theme-more")) {
            element.setAttribute("aria-pressed", "false");
        }
    });
    tile.classList.add("theme-selected");
    tile.setAttribute("aria-pressed", "true");
    if (tile.classList.contains("theme-extra")) {
        showAllThemes();
    }
}


function showAllThemes() {
    document.querySelectorAll(".theme-extra").forEach((tile) => {
        tile.classList.remove("d-none");
    });
    document.querySelector("#btnMoreThemes").classList.add("d-none");
}


function getSelectedTheme() {
    const selected = document.querySelector(".theme-tile.theme-selected");
    return (selected && selected.dataset.theme) ? selected.dataset.theme : "";
}


function togglePswVisibility() {
    const passwordRows = document.querySelectorAll(".password-row");
    const toShow = document.querySelector("#checkPrivateEvent").checked;
    passwordRows.forEach((row) => {
        if (toShow) {
            row.style.display = "block";
            row.style.animationPlayState = "running";
        } else {
            row.style.display = "none";
            const input = row.querySelector("input");
            input.value = "";
            setInvalid(input, false);
        }
    });
}


function updateCharCount() {
    const eventDescription = document.querySelector("#eventDescription");
    const maxLength = parseInt(eventDescription.getAttribute("maxlength"));
    const remaining = Math.max(maxLength - eventDescription.value.length, 0);
    document.querySelector("#descrCharCount").innerText = remaining;
}


/* ---------- Dates ---------- */

function getLanguage() {
    return document.querySelector("#wizard").dataset.lang || undefined;
}


function formatDay(dateString, options) {
    return new Intl.DateTimeFormat(getLanguage(), options).format(new Date(dateString.slice(0, 10) + "T00:00"));
}


function formatFullDate(dateString) {
    return formatDay(dateString, { weekday: "short", day: "numeric", month: "short" }) + " · " + dateString.slice(11, 16);
}


function addDate() {
    const dateInp = document.querySelector("#dateInp");
    const value = dateInp.value;
    if (!value) {
        return false;
    }
    if (selectedDates.includes(value)) {
        setInvalid(dateInp, true, gettext("This date has already been added."));
        return false;
    }
    if (selectedDates.length >= MAX_DATES) {
        setInvalid(dateInp, true, interpolate(gettext("You can add up to %s dates."), [MAX_DATES]));
        return false;
    }

    selectedDates.push(value);
    selectedDates.sort();
    dateInp.value = "";
    setInvalid(dateInp, false);
    renderDates();
    return true;
}


function removeDate(value) {
    selectedDates = selectedDates.filter((d) => d !== value);
    renderDates();
    saveLocally();
}


function renderDates() {
    const container = document.querySelector("#selectedDates");
    container.innerHTML = "";

    // Grouping the selected dates by day
    const days = {};
    selectedDates.forEach((d) => {
        const day = d.slice(0, 10);
        (days[day] = days[day] || []).push(d);
    });

    Object.keys(days).sort().forEach((day) => {
        const row = document.createElement("div");
        row.classList.add("date-day");

        const leaf = document.createElement("div");
        leaf.classList.add("date-mini-leaf");
        leaf.setAttribute("aria-hidden", "true");
        [
            ["date-mini-month", formatDay(day, { month: "short" })],
            ["date-mini-weekday", formatDay(day, { weekday: "short" })],
            ["date-mini-day", String(parseInt(day.slice(8, 10)))],
        ].forEach(([className, text]) => {
            const span = document.createElement("span");
            span.classList.add(className);
            span.textContent = text;
            leaf.appendChild(span);
        });
        row.appendChild(leaf);

        const times = document.createElement("div");
        times.classList.add("pill-list");
        days[day].forEach((d) => {
            times.appendChild(createPill(d.slice(11, 16), formatFullDate(d), () => removeDate(d)));
        });
        row.appendChild(times);
        container.appendChild(row);
    });
}


function createPill(text, fullText, onRemove) {
    const pill = document.createElement("span");
    pill.classList.add("wizard-pill");

    const label = document.createElement("span");
    label.textContent = text;
    pill.appendChild(label);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.classList.add("wizard-pill-remove");
    btn.setAttribute("aria-label", interpolate(gettext("Remove %s"), [fullText]));
    btn.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    btn.addEventListener('click', onRemove);
    pill.appendChild(btn);
    return pill;
}


/* ---------- Duration ---------- */

function selectDuration(value) {
    document.querySelectorAll(".duration-chip").forEach((chip) => {
        const isSelected = chip.dataset.minutes === value;
        chip.classList.toggle("active", isSelected);
        chip.setAttribute("aria-pressed", String(isSelected));
    });

    const custom = document.querySelector("#durationCustom");
    if (value === "custom") {
        custom.classList.remove("d-none");
        return;
    }
    custom.classList.add("d-none");
    setDurationInputs(parseInt(value));
    clearDurationErrors();
}


function setDurationInputs(totalMinutes) {
    document.querySelector("#durationDays").value = Math.floor(totalMinutes / (24 * 60));
    document.querySelector("#durationHours").value = Math.floor((totalMinutes % (24 * 60)) / 60);
    document.querySelector("#durationMinutes").value = totalMinutes % 60;
}


// Custom duration fields: selector, maximum value and error message
const DURATION_FIELDS = [
    ["#durationDays", 30, () => gettext("Days must be between 0 and %s.")],
    ["#durationHours", 23, () => gettext("Hours must be between 0 and %s.")],
    ["#durationMinutes", 59, () => gettext("Minutes must be between 0 and %s.")],
];


function readDurationInput(selector, max) {
    const raw = document.querySelector(selector).value.trim();
    const value = Number(raw === "" ? 0 : raw);
    if (!Number.isInteger(value) || value < 0 || value > max) {
        return null;
    }
    return value;
}


function getDuration() {
    const values = DURATION_FIELDS.map(([selector, max]) => readDurationInput(selector, max));
    if (values.includes(null)) {
        return null;
    }
    const [days, hours, minutes] = values;
    return (days * 24 * 60) + (hours * 60) + minutes;
}


function showDurationError(message, isZeroError = false) {
    const errorElement = document.querySelector("#durationError");
    errorElement.textContent = message;
    errorElement.dataset.zeroError = isZeroError ? "1" : "";
}


function refreshDurationErrors() {
    // While typing, the highlight is removed from the fields that have been corrected
    const errorElement = document.querySelector("#durationError");
    if (errorElement.dataset.zeroError) {
        if (getDuration() !== 0) {
            clearDurationErrors();
        }
        return;
    }
    let message = "";
    DURATION_FIELDS.forEach(([selector, max, text]) => {
        const input = document.querySelector(selector);
        if (!input.classList.contains("is-invalid")) {
            return;
        }
        if (readDurationInput(selector, max) === null) {
            message = message || interpolate(text(), [max]);
        } else {
            setInvalid(input, false);
        }
    });
    showDurationError(message);
}


function clearDurationErrors() {
    DURATION_FIELDS.forEach(([selector]) => setInvalid(document.querySelector(selector), false));
    showDurationError("");
}


function validateDuration() {
    // Only the wrong fields are highlighted, with a message explaining the limit
    clearDurationErrors();
    let message = "";
    DURATION_FIELDS.forEach(([selector, max, text]) => {
        if (readDurationInput(selector, max) === null) {
            setInvalid(document.querySelector(selector), true);
            if (!message) {
                message = interpolate(text(), [max]);
            }
        }
    });
    if (!message && getDuration() === 0) {
        DURATION_FIELDS.forEach(([selector]) => setInvalid(document.querySelector(selector), true));
        showDurationError(gettext("The duration must be longer than zero."), true);
        return false;
    }
    showDurationError(message);
    return message === "";
}


function formatDuration(totalMinutes) {
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    const parts = [];
    if (days > 0) {
        parts.push(days + gettext("d"));
    }
    if (hours > 0) {
        parts.push(hours + "h");
    }
    if (minutes > 0) {
        parts.push(minutes + "min");
    }
    return parts.join(" ");
}


/* ---------- Participants ---------- */

function createNewParticipant() {
    const participantInp = document.querySelector("#participantInp");
    const name = participantInp.value.trim().slice(0, 30);
    if (!name) {
        return false;
    }
    participantNames.push(name);
    participantInp.value = "";
    renderParticipants();
    saveLocally();
    return true;
}


function renderParticipants() {
    const list = document.querySelector("#participantList");
    list.innerHTML = "";
    participantNames.forEach((name, index) => {
        list.appendChild(createPill(name, name, () => {
            participantNames.splice(index, 1);
            renderParticipants();
            saveLocally();
        }));
    });
}


/* ---------- Validation ---------- */

function checkRequired(element, message) {
    if (element.value.trim().length === 0) {
        setInvalid(element, true, message);
        return false;
    }
    setInvalid(element, false);
    return true;
}


function validatePasswords() {
    const eventPassword1 = document.querySelector("#eventPassword1");
    const eventPassword2 = document.querySelector("#eventPassword2");
    if (!document.querySelector("#checkPrivateEvent").checked) {
        setInvalid(eventPassword1, false);
        setInvalid(eventPassword2, false);
        return true;
    }

    if (eventPassword1.value === "" || eventPassword2.value === "") {
        setInvalid(eventPassword1, true, gettext("You need to enter a password if you want to make the event private."));
        return false;
    }
    if (eventPassword1.value.length < PASSWORD_MIN_LENGTH) {
        setInvalid(eventPassword1, true, interpolate(gettext("The password must be at least %s characters long."), [PASSWORD_MIN_LENGTH]));
        return false;
    }
    setInvalid(eventPassword1, false);
    if (eventPassword1.value !== eventPassword2.value) {
        setInvalid(eventPassword2, true, gettext("Passwords don't match."));
        return false;
    }
    setInvalid(eventPassword2, false);
    return true;
}


function validateStep(step) {
    let isValid = true;

    if (step === "1") {
        isValid = checkRequired(document.querySelector("#eventTitle"), gettext("Insert a title for your event."));
    } else if (step === "2") {
        const dateInp = document.querySelector("#dateInp");
        if (selectedDates.length === 0) {
            setInvalid(dateInp, true, gettext("You have to choose at least one date."));
            isValid = false;
        } else {
            setInvalid(dateInp, false);
        }
        if (!validateDuration()) {
            isValid = false;
        }
    } else if (step === "4") {
        const authorOk = checkRequired(document.querySelector("#eventAuthor"), gettext("Choose a nickname."));
        const passwordsOk = validatePasswords();
        isValid = authorOk && passwordsOk;
    }

    setStepStatus(step, isValid ? "complete" : "error");
    return isValid;
}


function validateEvent() {
    // Returns the first step with errors (null if everything is valid)
    let firstError = null;
    ["1", "2", "3", "4"].forEach((step) => {
        if (!validateStep(step) && firstError === null) {
            firstError = step;
        }
    });
    return firstError;
}


/* ---------- Summary ---------- */

function summaryRow(icon, step, label, contentElements) {
    const row = document.createElement("div");
    row.classList.add("summary-row");

    const iconSpan = document.createElement("span");
    iconSpan.classList.add("summary-icon");
    iconSpan.innerHTML = `<i class="fa-solid fa-${icon}" aria-hidden="true"></i>`;
    row.appendChild(iconSpan);

    const body = document.createElement("div");
    body.classList.add("summary-body");
    const labelSpan = document.createElement("span");
    labelSpan.classList.add("summary-label");
    labelSpan.textContent = label;
    body.appendChild(labelSpan);
    contentElements.forEach((element) => body.appendChild(element));
    row.appendChild(body);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.classList.add("summary-edit");
    editBtn.dataset.editStep = step;
    editBtn.textContent = gettext("Edit");
    editBtn.setAttribute("aria-label", gettext("Edit") + ": " + label);
    row.appendChild(editBtn);

    // Highlighting sections with errors
    if (document.querySelector(`.wizard-step[data-step="${step}"]`).classList.contains("error")) {
        row.classList.add("summary-row-error");
    }
    return row;
}


function textElement(text, className) {
    const span = document.createElement("span");
    span.classList.add(className);
    span.textContent = text;
    return span;
}


function stepLabel(step) {
    return document.querySelector(`.wizard-step[data-step="${step}"] .wizard-step-label`).innerText.trim();
}


function renderSummary() {
    const summary = document.querySelector("#eventSummary");
    summary.innerHTML = "";

    // What
    const title = document.querySelector("#eventTitle").value.trim();
    const description = document.querySelector("#eventDescription").value.trim();
    summary.appendChild(summaryRow("book-open", "1", stepLabel("1"), [
        textElement(title || gettext("Missing title"), title ? "summary-main" : "summary-missing"),
        textElement(description || gettext("No description"), "summary-sub"),
    ]));

    // When
    const pills = document.createElement("div");
    pills.classList.add("summary-pills");
    selectedDates.forEach((d) => pills.appendChild(textElement(formatFullDate(d), "summary-pill")));
    const duration = getDuration();
    summary.appendChild(summaryRow("calendar-day", "2", stepLabel("2"), [
        selectedDates.length ? pills : textElement(gettext("No date selected"), "summary-missing"),
        textElement(gettext("Duration") + ": " + (duration ? formatDuration(duration) : "-"), "summary-sub"),
    ]));

    // Where
    const location = document.querySelector("#eventLocation").value.trim();
    const parking = document.querySelector("#eventParking").value.trim();
    const whereElements = [textElement(location || gettext("No location"), location ? "summary-main" : "summary-sub")];
    if (parking) {
        whereElements.push(textElement(gettext("Parking") + ": " + parking, "summary-sub"));
    }
    summary.appendChild(summaryRow("location-dot", "3", stepLabel("3"), whereElements));

    // Details
    const author = document.querySelector("#eventAuthor").value.trim();
    const selectedTheme = document.querySelector(".theme-tile.theme-selected .theme-tile-name");
    const allParticipants = (author ? [author] : []).concat(participantNames);
    const isPrivate = document.querySelector("#checkPrivateEvent").checked;
    summary.appendChild(summaryRow("star", "4", stepLabel("4"), [
        textElement(gettext("Organizer") + ": " + (author || "-"), author ? "summary-line" : "summary-missing"),
        textElement(gettext("Theme") + ": " + (selectedTheme ? selectedTheme.innerText.trim() : "-"), "summary-line"),
        textElement(gettext("Participants") + ": " + (allParticipants.join(", ") || "-"), "summary-line"),
        textElement(isPrivate ? gettext("Private event, protected by password") : gettext("Public event: anyone with the link can participate"), "summary-line"),
    ]));
}


/* ---------- Local draft and saving ---------- */

function saveLocally() {
    const location = document.querySelector("#eventLocation").value.trim();
    const parking = document.querySelector("#eventParking").value.trim();
    const duration = getDuration();

    const unsavedEvent = {
        author: document.querySelector("#eventAuthor").value,
        title: document.querySelector("#eventTitle").value.trim(),
        description: document.querySelector("#eventDescription").value.trim(),
        has_location: location.length > 0,
        location: location,
        has_parking: parking.length > 0,
        parking: parking,
        dates: [...selectedDates],
        duration: duration || 60,
        participants: participantNames.map((name) => ({ name: name, dates: [] })),
        event_theme: getSelectedTheme(),
        settings: {
            add_participant: document.querySelector("#checkAddParticipant").checked,
            edit_participant: document.querySelector("#checkEditParticipant").checked,
            remove_participant: document.querySelector("#checkRemoveParticipant").checked
        },
        // Security (passwords are never saved in localStorage)
        private_event: document.querySelector("#checkPrivateEvent").checked
    };

    localStorage.setItem("unsavedEvent", JSON.stringify(unsavedEvent));
}


async function sendEventToServer() {
    // Making sure the latest values are included
    saveLocally();

    const firstError = validateEvent();
    if (firstError !== null) {
        activateStep(firstError);
        showPageMsg("alert-danger", gettext("Please, check input fields."));
        return false;
    }

    const data = JSON.parse(localStorage.getItem("unsavedEvent"));

    let csrftoken = getCookie('csrftoken');
    if (!csrftoken) {
        csrftoken = document.querySelector("input[name=csrfmiddlewaretoken]").value;
    }

    // Adding author to event participants
    data["participants"] = [{name: data["author"], dates: []}].concat(data["participants"]);

    // Passwords are read from the form only when sending (never stored locally)
    data["password_1"] = document.querySelector("#eventPassword1").value;
    data["password_2"] = document.querySelector("#eventPassword2").value;

    let reqHeaders = new Headers();
    reqHeaders.append('Content-Type', 'application/json');
    reqHeaders.append('X-CSRFToken', csrftoken);

    let initObject = {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify(data),
        credentials: 'include',
    };

    const btnSave = document.querySelector("#btnSaveEvent");
    btnSave.disabled = true;
    showLoading();

    await fetch('/save-event/', initObject)
        .then(function (response) {
            return response.json();
        })
        .then(function (data) {
            eventCreatedSuccessfully(data);
            removeLoading();
        })
        .catch(function (err) {
            showPageMsg("alert-danger", gettext("An error has occurred. Please try again later."));
            removeLoading();
        })
        .finally(function () {
            btnSave.disabled = false;
        });
}


function eventCreatedSuccessfully(data) {
    if (data.status == "ERROR") {
        showPageMsg("alert-danger", data.description);
        return false;
    }

    const eventTitle = document.querySelector("#eventTitle").value.trim();
    const participationLink = new URL("/participate/" + data.item_id, window.location.origin).href;
    const adminLink = new URL("/edit-event/" + data.item_id + "?k=" + data.admin_key, window.location.origin).href;

    // Save data in history
    addToHistory({
        item_id: data.item_id,
        title: eventTitle,
        participation_link: participationLink,
        admin_link: adminLink
    });

    // Removing unsaved event from localStorage
    localStorage.removeItem("unsavedEvent");

    // Removing old alerts (if present)
    document.querySelectorAll(".alert-dismissible").forEach((alert) => alert.remove());

    // Links (the admin key is hidden on screen, but copied in full)
    const shortLink = (link) => link.replace(/^https?:\/\//, "");
    document.querySelector("#createdEventTitle").textContent = eventTitle;
    document.querySelector("#participantLinkText").textContent = shortLink(participationLink);
    document.querySelector("#adminLinkText").textContent = shortLink(adminLink).split("?k=")[0] + "?k=••••••••";
    document.querySelector("#openEventLink").href = participationLink;

    setupShareButton(participationLink, eventTitle);
    document.querySelector("#btnCopyParticipantLink").addEventListener('click', (e) => {
        copyLink(participationLink, e.currentTarget);
    });
    document.querySelector("#btnCopyAdminLink").addEventListener('click', (e) => {
        copyLink(adminLink, e.currentTarget);
    });
    document.querySelector("#btnShowQR").addEventListener('click', () => {
        showQRCode(participationLink);
    });

    // Replacing the wizard with the "Event created" page
    const titleSection = document.querySelector(".title-section");
    if (titleSection) {
        titleSection.classList.add("d-none");
    }
    document.querySelector("#wizard").classList.add("d-none");
    const createdPage = document.querySelector("#eventCreated");
    createdPage.classList.remove("d-none");
    startSnow();
    window.scrollTo({ top: 0 });
    createdPage.querySelector(".created-title").focus({ preventScroll: true });
}


function setupShareButton(link, eventTitle) {
    const btnShare = document.querySelector("#btnShareLink");
    const text = gettext("You've been invited to an event on Schedama: ") + eventTitle;

    if (navigator.share) {
        // Native share sheet (phones and most recent browsers)
        btnShare.addEventListener('click', async () => {
            try {
                await navigator.share({ title: eventTitle, text: text, url: link });
            } catch (err) {
                // The user closed the share sheet: nothing to do
            }
        });
        return;
    }

    // Browsers without native sharing: menu with the most used apps
    document.querySelector("#shareWhatsapp").href = "https://api.whatsapp.com/send?text=" + encodeURIComponent(text + "\n" + link);
    document.querySelector("#shareTelegram").href = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(text);
    document.querySelector("#shareEmail").href = "mailto:?subject=" + encodeURIComponent(eventTitle) + "&body=" + encodeURIComponent(text + "\n" + link);
    btnShare.setAttribute("data-bs-toggle", "dropdown");
    bootstrap.Dropdown.getOrCreateInstance(btnShare);
}


async function copyLink(link, btn) {
    let copied = false;
    try {
        await navigator.clipboard.writeText(link);
        copied = true;
    } catch (err) {
        // Fallback for browsers without the Clipboard API
        const textArea = document.createElement("textarea");
        textArea.value = link;
        textArea.setAttribute("readonly", "");
        textArea.style.position = "fixed";
        textArea.style.opacity = "0";
        document.body.appendChild(textArea);
        textArea.select();
        try {
            copied = document.execCommand("copy");
        } catch (e) {
            copied = false;
        }
        textArea.remove();
    }

    if (!copied) {
        showPageMsg("alert-danger", gettext("An error has occurred. Please try again later."));
        return false;
    }

    // Temporary feedback on the button
    const label = btn.querySelector(".copy-label");
    const icon = btn.querySelector("i");
    if (!btn.dataset.label) {
        btn.dataset.label = label.textContent;
    }
    label.textContent = gettext("Copied!");
    icon.className = "fa-solid fa-check";
    btn.classList.add("copied");
    clearTimeout(btn.copyTimer);
    btn.copyTimer = setTimeout(() => {
        label.textContent = btn.dataset.label;
        icon.className = "fa-regular fa-copy";
        btn.classList.remove("copied");
    }, 2000);
    return true;
}


const QR_LIBRARY_URL = "https://unpkg.com/qr-code-styling@1.9.2/lib/qr-code-styling.js";

function loadScript(src) {
    // Loads a script only when it is needed
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = () => {
            script.remove();
            reject();
        };
        document.head.appendChild(script);
    });
}


async function showQRCode(link) {
    bootstrap.Modal.getOrCreateInstance(document.querySelector("#modalQR")).show();

    const qrDiv = document.querySelector("#qrDiv");
    if (qrDiv.querySelector("canvas, svg")) {
        return true;
    }
    qrDiv.innerHTML = '<div class="spinner-border text-light" aria-hidden="true"></div>';
    try {
        if (typeof QRCodeStyling === "undefined") {
            await loadScript(QR_LIBRARY_URL);
        }
        qrDiv.innerHTML = "";
        generateQR(link);
    } catch (err) {
        qrDiv.textContent = gettext("An error has occurred. Please try again later.");
        return false;
    }
    return true;
}

/*
  إعدادات الرواية:
  ضع غلاف الرواية في images/cover.jpg، والصفحات في 01.jpg و02.jpg و03.jpg...
*/
const CONFIG = {
  title: "الدار المهجورة",
  subtitle: "رواية غموض وإثارة",
  author: "إصدار خاص",
  storyConcept:
    "على أطراف البلدة القديمة، تقف دارٌ مهجورة منذ عقود، تُحكى عنها همساتٌ لا تجرؤ الألسن على ترديدها ليلاً. حين يُفتح بابها الموصد أخيراً، لا يعثر الداخل على غبار الزمن فحسب، بل على ذكرياتٍ حيةٍ وأسرارٍ كانت تنتظر من يقرأها سطراً بسطر.",
  pageCount: 10,
  cover: "images/cover.jpg",
  imageFolder: "images/",
  imageExtension: ".jpg"
};

const $ = id => document.getElementById(id);
const book = $("book");
const bookShell = $("bookShell");
const leftImage = $("leftImage");
const rightImage = $("rightImage");
const introLeft = $("introLeft");
const introRight = $("introRight");
const flipSheet = $("flipSheet");
const flipFront = $("flipFront");
const flipBack = $("flipBack");
const helpModal = $("helpModal");

let bookState = "closed"; // "closed" | "intro" | "reading"
let spreadIndex = 0;
let isAnimating = false;
let toastTimer = null;
const totalSpreads = Math.ceil(CONFIG.pageCount / 2);
const OPEN_DURATION = 950;
const TURN_DURATION = 900;

// ذاكرة تخزين وفك تشفير الصور مسبقاً لمنع أي تأخر عند التقليب
const imageCache = new Map();

// حالة التدوير ثلاثي الأبعاد بالماوس
let rotX = 4;
let rotY = -18;
let isDragging = false;
let dragMoved = false;
let startPointerX = 0;
let startPointerY = 0;
let startRotX = 0;
let startRotY = 0;

// تهيئة بيانات الرواية في الغلاف والصفحة الأولى
document.title = `${CONFIG.title} — قارئ الرواية`;
$("bookTitle").textContent = CONFIG.title;
$("bookSubtitle").textContent = CONFIG.subtitle;
$("coverTitle").textContent = CONFIG.title;
$("coverAuthor").textContent = CONFIG.author;
$("introTitle").textContent = CONFIG.title;
$("introSubtitle").textContent = CONFIG.subtitle;
$("introAuthor").textContent = CONFIG.author;
$("storyConcept").textContent = CONFIG.storyConcept;
$("totalPages").textContent = CONFIG.pageCount;

const cover = $("coverImage");
cover.onerror = () => {
  cover.style.display = "none";
  $("coverFallback").style.display = "flex";
};
cover.onload = () => {
  cover.style.display = "block";
  $("coverFallback").style.display = "none";
};
cover.src = CONFIG.cover;

function updateShellTransform() {
  bookShell.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
}

// توليد ذرات غبار خفيفة في جو الدار المهجورة
function initDustMotes() {
  const dustLayer = $("dustLayer");
  if (!dustLayer) return;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 22; i++) {
    const mote = document.createElement("span");
    mote.className = "dust-mote";
    const size = 2 + Math.random() * 3.5;
    mote.style.width = `${size}px`;
    mote.style.height = `${size}px`;
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.top = `${25 + Math.random() * 70}%`;
    mote.style.animationDuration = `${8 + Math.random() * 12}s`;
    mote.style.animationDelay = `${-Math.random() * 15}s`;
    fragment.appendChild(mote);
  }
  dustLayer.appendChild(fragment);
}

// توليد نجوم متلألئة في سماء الدار المهجورة
function initStars() {
  const starsLayer = $("starsLayer");
  if (!starsLayer) return;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 48; i++) {
    const star = document.createElement("span");
    star.className = "star";
    const size = 1.2 + Math.random() * 2.2;
    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.left = `${Math.random() * 100}%`;
    star.style.top = `${Math.random() * 92}%`;
    star.style.animationDuration = `${2.2 + Math.random() * 3.8}s`;
    star.style.animationDelay = `${-Math.random() * 4}s`;
    fragment.appendChild(star);
  }
  starsLayer.appendChild(fragment);
}

function pagePath(n) {
  return `${CONFIG.imageFolder}${String(n).padStart(2, "0")}${CONFIG.imageExtension}`;
}

function preloadPage(n) {
  if (n < 1 || n > CONFIG.pageCount) return Promise.resolve();
  if (imageCache.has(n)) return imageCache.get(n);

  const promise = new Promise(resolve => {
    const img = new Image();
    img.src = pagePath(n);
    const done = () => resolve();
    if (img.decode) {
      img.decode().then(done).catch(done);
    } else {
      img.onload = done;
      img.onerror = done;
    }
  });
  imageCache.set(n, promise);
  return promise;
}

function preloadSpread(idx) {
  if (idx < 0 || idx >= totalSpreads) return;
  preloadPage(idx * 2 + 1);
  preloadPage(idx * 2 + 2);
}

function setPage(img, n, notifyMissing = true) {
  if (img.dataset.page === String(n)) return;
  img.dataset.page = String(n);
  img.onerror = null;

  if (n < 1 || n > CONFIG.pageCount) {
    img.removeAttribute("src");
    img.style.visibility = "hidden";
    return;
  }

  img.style.visibility = "visible";
  img.onerror = () => {
    img.style.visibility = "hidden";
    if (notifyMissing) showToast(`لم أجد الصورة: ${pagePath(n)}`);
  };
  img.src = pagePath(n);
}

function showIntroPages(show) {
  introLeft.hidden = !show;
  introRight.hidden = !show;
  if (show) {
    leftImage.style.visibility = "hidden";
    rightImage.style.visibility = "hidden";
    $("leftNumber").textContent = "";
    $("rightNumber").textContent = "";
  }
}

function renderSpread() {
  $("homeBtn").disabled = bookState === "closed" || isAnimating;
  $("introBtn").disabled = bookState === "intro" || isAnimating;

  if (bookState === "closed") {
    showIntroPages(false);
    $("currentPage").textContent = 0;
    $("progressBar").style.width = "0%";
    $("prevBtn").disabled = true;
    $("nextBtn").disabled = true;
    $("readerHint").textContent = "اسحب لتدوير الكتاب ثلاثي الأبعاد • اضغط لفتحه";
    $("statusText").textContent = "جاهز للقراءة";
    return;
  }

  if (bookState === "intro") {
    showIntroPages(true);
    $("currentPage").textContent = 0;
    $("progressBar").style.width = "0%";
    $("prevBtn").disabled = true;
    $("nextBtn").disabled = isAnimating;
    $("readerHint").textContent = "اضغط على الصفحة الأولى للدخول إلى الرواية";
    $("statusText").textContent = "مقدمة الرواية";
    preloadSpread(0);
    return;
  }

  showIntroPages(false);
  const first = spreadIndex * 2 + 1;
  const second = first + 1;
  setPage(leftImage, first <= CONFIG.pageCount ? first : 0);
  setPage(rightImage, second <= CONFIG.pageCount ? second : 0);
  $("leftNumber").textContent = first <= CONFIG.pageCount ? first : "";
  $("rightNumber").textContent = second <= CONFIG.pageCount ? second : "";

  const current = Math.min(CONFIG.pageCount, second <= CONFIG.pageCount ? second : first);
  $("currentPage").textContent = current;
  $("progressBar").style.width = `${(current / CONFIG.pageCount) * 100}%`;

  $("prevBtn").disabled = isAnimating;
  $("nextBtn").disabled = spreadIndex >= totalSpreads - 1 || isAnimating;
  $("readerHint").textContent = `الصفحات ${first}${second <= CONFIG.pageCount ? " – " + second : ""} من ${CONFIG.pageCount}`;
  $("statusText").textContent = "وضع القراءة";

  preloadSpread(spreadIndex + 1);
  preloadSpread(spreadIndex - 1);
}

// فتح الكتاب من الوضع المغلق إلى وضع 3D المفتوح (الصفحة الأولى)
function openBook() {
  if (bookState !== "closed" || isAnimating) return;
  isAnimating = true;
  bookState = "intro";
  showIntroPages(true);
  preloadSpread(0);

  book.classList.remove("closed", "dragging");
  book.classList.add("opening");

  window.setTimeout(() => {
    book.classList.remove("opening");
    book.classList.add("intro-open");
    isAnimating = false;
    renderSpread();
  }, OPEN_DURATION);
}

// الدخول من الصفحة الأولى (المقدمة) إلى صفحات الرواية بانيميشن سلس
async function enterStory() {
  if (bookState !== "intro" || isAnimating) return;
  isAnimating = true;
  $("nextBtn").disabled = true;

  await Promise.all([preloadPage(1), preloadPage(2)]);

  book.classList.add("entering-story");
  book.classList.remove("intro-open");
  book.classList.add("open");

  // تقليب بصري سلس من صفحة مفهوم القصة إلى أول صفحتين
  setPage(flipFront, 0, false);
  setPage(flipBack, 1 <= CONFIG.pageCount ? 1 : 0, false);
  showIntroPages(false);
  setPage(leftImage, 0, false);
  setPage(rightImage, 2 <= CONFIG.pageCount ? 2 : 0);
  $("rightNumber").textContent = 2 <= CONFIG.pageCount ? 2 : "";

  flipSheet.className = "flip-sheet";
  flipSheet.style.left = "50%";
  flipSheet.style.display = "block";
  void flipSheet.offsetWidth;
  flipSheet.classList.add("turning");

  let finished = false;
  const finishEnter = () => {
    if (finished) return;
    finished = true;
    bookState = "reading";
    spreadIndex = 0;
    setPage(leftImage, 1 <= CONFIG.pageCount ? 1 : 0);
    $("leftNumber").textContent = 1 <= CONFIG.pageCount ? 1 : "";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flipSheet.className = "flip-sheet";
        flipSheet.style.display = "none";
        book.classList.remove("entering-story");
        isAnimating = false;
        renderSpread();
      });
    });
  };

  flipSheet.addEventListener("animationend", finishEnter, { once: true });
  window.setTimeout(finishEnter, TURN_DURATION + 80);
}

function backToIntro() {
  if (bookState !== "reading" || isAnimating) return;
  bookState = "intro";
  spreadIndex = 0;
  book.classList.remove("open");
  book.classList.add("intro-open");
  renderSpread();
}

function goHome() {
  if (isAnimating || bookState === "closed") return;
  bookState = "closed";
  spreadIndex = 0;
  book.classList.remove("open", "opening", "intro-open", "entering-story");
  book.classList.add("closed");
  flipSheet.className = "flip-sheet";
  flipSheet.style.display = "none";
  rotX = 4;
  rotY = -18;
  updateShellTransform();
  renderSpread();
}

async function turnPage(direction) {
  if (isAnimating) return;
  if (bookState === "intro" && direction > 0) {
    enterStory();
    return;
  }
  if (bookState !== "reading") return;
  if (direction < 0 && spreadIndex === 0) {
    backToIntro();
    return;
  }

  const next = spreadIndex + direction;
  if (next < 0 || next >= totalSpreads) return;

  isAnimating = true;
  $("prevBtn").disabled = true;
  $("nextBtn").disabled = true;

  const oldFirst = spreadIndex * 2 + 1;
  const oldSecond = oldFirst + 1;
  const newFirst = next * 2 + 1;
  const newSecond = newFirst + 1;

  // انتظار فك تشفير الصور قبل بدء الحركة حتى لا تتأخر الصورة عن الانيميشن
  await Promise.all([
    preloadPage(oldFirst),
    preloadPage(oldSecond),
    preloadPage(newFirst),
    preloadPage(newSecond)
  ]);

  if (direction > 0) {
    setPage(flipFront, oldSecond <= CONFIG.pageCount ? oldSecond : 0, false);
    setPage(flipBack, newFirst <= CONFIG.pageCount ? newFirst : 0, false);
    setPage(rightImage, newSecond <= CONFIG.pageCount ? newSecond : 0);
    $("rightNumber").textContent = newSecond <= CONFIG.pageCount ? newSecond : "";
    flipSheet.className = "flip-sheet";
    flipSheet.style.left = "50%";
  } else {
    setPage(flipFront, oldFirst <= CONFIG.pageCount ? oldFirst : 0, false);
    setPage(flipBack, newSecond <= CONFIG.pageCount ? newSecond : 0, false);
    setPage(leftImage, newFirst <= CONFIG.pageCount ? newFirst : 0);
    $("leftNumber").textContent = newFirst <= CONFIG.pageCount ? newFirst : "";
    flipSheet.className = "flip-sheet";
    flipSheet.style.left = "0";
  }

  flipSheet.style.display = "block";
  void flipSheet.offsetWidth;
  flipSheet.classList.add(direction > 0 ? "turning" : "turning-back");

  let finished = false;
  const finishTurn = () => {
    if (finished) return;
    finished = true;
    spreadIndex = next;

    // تحديث الصفحة المقابلة أولاً ثم إخفاء ورقة التقليب في الإطار التالي لمنع أي وميض
    if (direction > 0) {
      setPage(leftImage, newFirst <= CONFIG.pageCount ? newFirst : 0);
      $("leftNumber").textContent = newFirst <= CONFIG.pageCount ? newFirst : "";
    } else {
      setPage(rightImage, newSecond <= CONFIG.pageCount ? newSecond : 0);
      $("rightNumber").textContent = newSecond <= CONFIG.pageCount ? newSecond : "";
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flipSheet.className = "flip-sheet";
        flipSheet.style.display = "none";
        isAnimating = false;
        renderSpread();
      });
    });
  };

  flipSheet.addEventListener("animationend", finishTurn, { once: true });
  window.setTimeout(finishTurn, TURN_DURATION + 80);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function toggleMood() {
  const isMoon = document.body.classList.toggle("theme-moon");
  document.body.classList.toggle("theme-candle", !isMoon);
  $("moodBtn").textContent = isMoon ? "🌙" : "🕯";
  showToast(isMoon ? "تم تفعيل إضاءة ضوء القمر" : "تم تفعيل إضاءة الشمعة الدافئة");
}

function toggleHouseLight() {
  const btn = $("toggleHouseLight");
  const isOn = document.body.classList.toggle("house-light-on");
  document.body.classList.toggle("house-light-off", !isOn);
  btn.classList.toggle("active", isOn);
  btn.setAttribute("aria-pressed", String(isOn));
  showToast(isOn ? "تم تشغيل نور البيت" : "تم إطفاء نور البيت");
}

function toggleMoon() {
  const btn = $("toggleMoon");
  const isOn = document.body.classList.toggle("moon-on");
  document.body.classList.toggle("moon-off", !isOn);
  btn.classList.toggle("active", isOn);
  btn.setAttribute("aria-pressed", String(isOn));
  showToast(isOn ? "تم إظهار القمر" : "تم إخفاء القمر");
}

function openHelpModal() {
  helpModal.hidden = false;
}

function closeHelpModal() {
  helpModal.hidden = true;
}

// التدوير ثلاثي الأبعاد بالماوس/اللمس + الفتح عند النقر
book.addEventListener("pointerdown", event => {
  if (bookState !== "closed" || isAnimating) return;
  isDragging = true;
  dragMoved = false;
  startPointerX = event.clientX;
  startPointerY = event.clientY;
  startRotX = rotX;
  startRotY = rotY;
  book.classList.add("dragging");
  book.setPointerCapture(event.pointerId);
});

book.addEventListener("pointermove", event => {
  if (!isDragging || bookState !== "closed" || isAnimating) return;
  const dx = event.clientX - startPointerX;
  const dy = event.clientY - startPointerY;
  if (Math.hypot(dx, dy) > 6) dragMoved = true;

  rotY = startRotY + dx * 0.45;
  rotX = Math.max(-55, Math.min(55, startRotX - dy * 0.35));
  updateShellTransform();
});

const endDrag = event => {
  if (!isDragging) return;
  isDragging = false;
  book.classList.remove("dragging");
  if (book.hasPointerCapture(event.pointerId)) {
    book.releasePointerCapture(event.pointerId);
  }
  if (!dragMoved && bookState === "closed" && !isAnimating) {
    openBook();
  }
};

book.addEventListener("pointerup", endDrag);
book.addEventListener("pointercancel", endDrag);

$("coverPanel").addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openBook();
  }
});

$("enterStoryBtn").addEventListener("click", event => {
  event.stopPropagation();
  enterStory();
});

$("leftPageBox").addEventListener("click", () => turnPage(-1));
$("rightPageBox").addEventListener("click", () => turnPage(1));
$("homeBtn").addEventListener("click", goHome);
$("introBtn").addEventListener("click", () => {
  if (bookState === "closed") openBook();
  else if (bookState === "reading") backToIntro();
});
$("prevBtn").addEventListener("click", () => turnPage(-1));
$("nextBtn").addEventListener("click", () => turnPage(1));
$("toggleHouseLight").addEventListener("click", toggleHouseLight);
$("toggleMoon").addEventListener("click", toggleMoon);
$("moodBtn").addEventListener("click", toggleMood);
$("helpBtn").addEventListener("click", openHelpModal);
$("closeHelpBtn").addEventListener("click", closeHelpModal);

helpModal.addEventListener("click", event => {
  if (event.target === helpModal) closeHelpModal();
});

$("fullscreenBtn").addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    showToast("ملء الشاشة غير متاح في هذا المتصفح.");
  }
});

// دعم السحب باللمس لتقليب الصفحات على الهاتف
let touchStartX = 0;
$("spread").addEventListener("touchstart", event => {
  touchStartX = event.changedTouches[0].clientX;
}, { passive: true });

$("spread").addEventListener("touchend", event => {
  const diff = event.changedTouches[0].clientX - touchStartX;
  if (Math.abs(diff) < 42) return;
  if (diff < 0) turnPage(1);
  else turnPage(-1);
}, { passive: true });

// اختصارات لوحة المفاتيح
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !helpModal.hidden) {
    closeHelpModal();
    return;
  }
  if (!helpModal.hidden) return;
  if (event.key === "ArrowRight") turnPage(1);
  if (event.key === "ArrowLeft") turnPage(-1);
  if (event.key === "Home") goHome();
  if (event.key === "Enter") {
    if (bookState === "closed") openBook();
    else if (bookState === "intro") enterStory();
  }
});

updateShellTransform();
initStars();
initDustMotes();
renderSpread();
preloadSpread(0);

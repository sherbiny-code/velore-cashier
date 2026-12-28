
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Firebase
const firebaseConfig = {
  apiKey: "AIzaSyB04aoMCQ1TjgJrv3mLNr_UpNpjVbD0v4k",
  authDomain: "velore-cashier-e3e81.firebaseapp.com",
  projectId: "velore-cashier-e3e81",
  storageBucket: "velore-cashier-e3e81.firebasestorage.app",
  messagingSenderId: "118789220727",
  appId: "1:118789220727:web:d747f8ebcd6a6ad776d972",
  measurementId: "G-LV1PGXFLBX"
};

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getFirestore(fb);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

let currentUser = null;
let invoices = [];
let unsubscribe = null;
let editingId = null;

const $ = id => document.getElementById(id);

// أدوات مساعدة
const money = n =>
  (Number(n) || 0).toLocaleString("en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " ج.م";

const grams = n =>
  (Number(n) || 0).toLocaleString("en-EG", {
    maximumFractionDigits: 3
  }) + " جم";

const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

const normalizeName = n =>
  String(n || "").trim().toLocaleLowerCase("ar");

const userInvoices = () =>
  collection(db, "users", currentUser.uid, "invoices");

// التاريخ المحلي بصيغة مناسبة لحقل date
function todayDate() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// الرسائل
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    $("toast").classList.add("hidden");
  }, 3500);
}

function loading(value) {
  $("loading").classList.toggle("hidden", !value);
}

function errorText(e) {
  const messages = {
    "auth/unauthorized-domain":
      "أضف نطاق الموقع في Firebase Authorized domains.",

    "auth/email-already-in-use":
      "هذا البريد مسجل بالفعل.",

    "auth/invalid-email":
      "البريد الإلكتروني غير صحيح.",

    "auth/weak-password":
      "كلمة المرور ضعيفة. استخدم 6 أحرف على الأقل.",

    "auth/invalid-credential":
      "البريد الإلكتروني أو كلمة المرور غير صحيحين.",

    "auth/wrong-password":
      "كلمة المرور غير صحيحة.",

    "auth/user-not-found":
      "لا يوجد حساب بهذا البريد.",

    "auth/too-many-requests":
      "محاولات كثيرة. حاول لاحقاً.",

    "auth/network-request-failed":
      "تحقق من اتصال الإنترنت.",

    "permission-denied":
      "راجع صلاحيات Firestore Rules.",

    "unavailable":
      "تحقق من اتصال الإنترنت.",

    "auth/popup-closed-by-user":
      "تم إغلاق نافذة تسجيل الدخول.",

    "auth/popup-blocked":
      "المتصفح منع نافذة تسجيل الدخول.",

    "auth/account-exists-with-different-credential":
      "هذا البريد مسجل بطريقة دخول أخرى. ادخل بالطريقة الأصلية أولاً."
  };

  return messages[e.code] || e.message || "حدث خطأ غير معروف.";
}

// زر تسجيل الدخول باستخدام Google
const googleButton = document.createElement("button");

googleButton.type = "button";
googleButton.id = "googleLoginBtn";
googleButton.className = "btn light";

googleButton.style.cssText =
  "width:100%;min-height:45px;margin-top:9px;display:flex;align-items:center;justify-content:center;gap:10px";

googleButton.innerHTML = `
  <span style="font-weight:bold;color:#4285F4;font-size:19px">G</span>
  تسجيل الدخول باستخدام Google
`;

$("loginBtn").insertAdjacentElement("afterend", googleButton);

// بيانات تسجيل الدخول
function getCredentials() {
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  if (!email || !password) {
    toast("اكتب البريد الإلكتروني وكلمة المرور.");
    return null;
  }

  return { email, password };
}

// تسجيل الدخول بالبريد
$("loginBtn").onclick = async () => {
  const d = getCredentials();
  if (!d) return;

  try {
    loading(true);
    await signInWithEmailAndPassword(auth, d.email, d.password);
  } catch (e) {
    toast(errorText(e));
  } finally {
    loading(false);
  }
};

// إنشاء حساب جديد
$("registerBtn").onclick = async () => {
  const d = getCredentials();
  if (!d) return;

  try {
    loading(true);
    await createUserWithEmailAndPassword(
      auth,
      d.email,
      d.password
    );

    toast("تم إنشاء الحساب بنجاح.");
  } catch (e) {
    toast(errorText(e));
  } finally {
    loading(false);
  }
};

// استعادة كلمة المرور
$("resetPasswordBtn").onclick = async () => {
  const email = $("authEmail").value.trim();

  if (!email) {
    toast("اكتب بريدك الإلكتروني أولاً.");
    return;
  }

  try {
    loading(true);
    await sendPasswordResetEmail(auth, email);
    toast("تم إرسال رابط استعادة كلمة المرور.");
  } catch (e) {
    toast(errorText(e));
  } finally {
    loading(false);
  }
};

// تسجيل الدخول بجوجل
googleButton.onclick = async () => {
  try {
    loading(true);
    await signInWithPopup(auth, googleProvider);
  } catch (e) {
    if (
      e.code === "auth/popup-blocked" ||
      e.code === "auth/operation-not-supported-in-this-environment"
    ) {
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (redirectError) {
        toast(errorText(redirectError));
        loading(false);
      }
    } else {
      toast(errorText(e));
      loading(false);
    }
  }
};

// استكمال تسجيل الدخول بعد الرجوع من Google
getRedirectResult(auth).catch(e => {
  toast(errorText(e));
}).finally(() => {
  loading(false);
});

// تسجيل الخروج
$("logoutBtn").onclick = async () => {
  try {
    await signOut(auth);
  } catch (e) {
    toast(errorText(e));
  }
};

// صورة وبيانات الحساب
function updateProfile(user) {
  $("userName").textContent = user.displayName
    ? `${user.displayName} · ${user.email || ""}`
    : user.email || "";

  const photo = $("userPhoto");

  if (user.photoURL) {
    photo.src = user.photoURL;
    photo.style.objectFit = "cover";
    photo.referrerPolicy = "no-referrer";
  } else {
    photo.src = "./icons/icon-192.png";
  }

  photo.onerror = () => {
    photo.onerror = null;
    photo.src = "./icons/icon-192.png";
  };
}

// متابعة حالة الحساب
onAuthStateChanged(auth, user => {
  currentUser = user;

  if (user) {
    $("login").classList.add("hidden");
    $("app").classList.remove("hidden");

    updateProfile(user);
    listenInvoices();
  } else {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    invoices = [];

    $("app").classList.add("hidden");
    $("login").classList.remove("hidden");

    loading(false);
  }
});

// تحميل الفواتير من Firestore
function listenInvoices() {
  if (unsubscribe) unsubscribe();

  loading(true);

  unsubscribe = onSnapshot(
    userInvoices(),

    snap => {
      invoices = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      invoices.sort((a, b) =>
        (b.createdAt?.seconds || 0) -
        (a.createdAt?.seconds || 0) ||
        (Number(b.invoiceNo) || 0) -
        (Number(a.invoiceNo) || 0)
      );

      renderAll();
      loading(false);
    },

    e => {
      loading(false);
      toast(errorText(e));
    }
  );
}

// حساب المخزون
function getStock(excludeId = null) {
  const map = {};

  invoices
    .filter(x => x.id !== excludeId)
    .forEach(inv => {
      (inv.items || []).forEach(it => {
        const key = normalizeName(it.name);

        if (!key) return;

        if (!map[key]) {
          map[key] = {
            name: it.name,
            bought: 0,
            sold: 0,
            salesValue: 0
          };
        }

        if (inv.type === "buy") {
          map[key].bought += Number(it.qty) || 0;
        } else {
          map[key].sold += Number(it.qty) || 0;
          map[key].salesValue += Number(it.total) || 0;
        }
      });
    });

  Object.values(map).forEach(x => {
    x.remaining = x.bought - x.sold;
  });

  return map;
}

// تحديث كل الصفحات
function renderAll() {
  renderStock();
  renderDashboard();
  renderInvoices();
}

// عرض المخزن
function renderStock() {
  const vals = Object.values(getStock());
  const q = $("stockSearch").value.trim().toLowerCase();

  const rows = vals.filter(x =>
    String(x.name).toLowerCase().includes(q)
  );

  $("stockRows").innerHTML = rows.length
    ? rows.map(x => `
      <tr>
        <td><b>${esc(x.name)}</b></td>
        <td>${grams(x.bought)}</td>
        <td>${grams(x.sold)}</td>
        <td>
          <b style="color:${x.remaining < 0 ? "var(--red)" : "var(--green)"}">
            ${grams(x.remaining)}
          </b>
        </td>
        <td>${money(x.salesValue)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="5" class="empty">لا توجد أصناف حتى الآن</td></tr>`;
}

$("stockSearch").oninput = renderStock;

// ملخص الفاتورة
function invoiceSummary(i) {
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 0;border-bottom:1px solid var(--line)">
      <div>
        <b>#${i.invoiceNo}</b>
        <div class="invoice-meta">
          ${i.type === "buy" ? "شراء" : "بيع"} · ${esc(i.date || "")}
        </div>
      </div>
      <b>${money(i.total)}</b>
    </div>
  `;
}

// لوحة التحكم
function renderDashboard() {
  const vals = Object.values(getStock());

  $("sProducts").textContent = vals.length;

  $("sStock").textContent = grams(
    vals.reduce((a, x) => a + x.remaining, 0)
  );

  $("sBuy").textContent = money(
    invoices
      .filter(x => x.type === "buy")
      .reduce((a, x) => a + (Number(x.total) || 0), 0)
  );

  $("sSell").textContent = money(
    invoices
      .filter(x => x.type === "sell")
      .reduce((a, x) => a + (Number(x.total) || 0), 0)
  );

  $("recentInvoices").innerHTML =
    invoices.slice(0, 5).map(invoiceSummary).join("") ||
    '<div class="empty">لا توجد فواتير حتى الآن</div>';
}

// التنقل بين الصفحات
function showTab(tab) {
  ["home", "stock", "record", "invoices"].forEach(x => {
    $(x + "Page").classList.toggle("hidden", x !== tab);
  });

  document.querySelectorAll(".nav button").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === tab);
  });

  if (tab === "record" && !editingId) {
    resetForm();
  }

  if (tab === "invoices") {
    renderInvoices();
  }
}

// القائمة
$("menuToggle").onclick = () => {
  const open = !$("mainNav").classList.contains("open");

  $("mainNav").classList.toggle("open", open);
  $("menuToggle").setAttribute("aria-expanded", String(open));
};

document.querySelectorAll(".nav button").forEach(b => {
  b.onclick = () => {
    showTab(b.dataset.tab);

    $("mainNav").classList.remove("open");
    $("menuToggle").setAttribute("aria-expanded", "false");
  };
});

document.addEventListener("click", e => {
  if (!e.target.closest(".menu-wrap")) {
    $("mainNav").classList.remove("open");
    $("menuToggle").setAttribute("aria-expanded", "false");
  }
});

// إعادة ضبط نموذج الفاتورة
function resetForm() {
  editingId = null;

  $("recordTitle").textContent = "تسجيل فاتورة";
  $("saveInvoiceBtn").textContent = "حفظ الفاتورة";
  $("cancelEditBtn").style.display = "none";

  $("invoiceType").disabled = false;
  $("invoiceType").value = "buy";

  $("invoiceDate").value = todayDate();
  $("invoiceNotes").value = "";

  $("itemsContainer").innerHTML = "";

  addItem();
  calcTotal();
}

// إضافة صنف
function addItem(item = {}) {
  const row = document.createElement("div");
  row.className = "item-row";

  row.innerHTML = `
    <div class="item-head">
      <b>صنف جديد</b>
      <button type="button" class="btn danger removeItem">حذف</button>
    </div>

    <div class="item-fields">

      <div class="field">
        <label>اسم البرفان</label>
        <input class="item-name"
          placeholder="مثال: مسك أبيض"
          value="${esc(item.name || "")}">
      </div>

      <div class="field">
        <label>الكمية (جرام)</label>
        <input class="item-qty"
          type="number"
          min="0.001"
          step="0.001"
          placeholder="0"
          value="${item.qty ?? ""}">
      </div>

      <div class="field">
        <label>سعر الجرام (جنيه)</label>
        <input class="item-price"
          type="number"
          min="0"
          step="0.01"
          placeholder="0"
          value="${item.price ?? ""}">
      </div>

      <div class="field">
        <label>المبلغ</label>
        <input class="item-total-field"
          readonly
          value="${item.total ? money(item.total) : "0.00 ج.م"}">
      </div>

    </div>

    <div class="item-total">
      المبلغ = الكمية × سعر الجرام
    </div>
  `;

  $("itemsContainer").appendChild(row);

  row.querySelector(".removeItem").onclick = () => {
    row.remove();
    calcTotal();
  };

  row.querySelectorAll(
    ".item-qty,.item-price,.item-name"
  ).forEach(el => {
    el.addEventListener("input", calcTotal);
  });

  calcTotal();
}

// زر إضافة صنف
$("addItemBtn").onclick = () => addItem();

// إلغاء التعديل
$("cancelEditBtn").onclick = () => {
  resetForm();
  showTab("invoices");
};

// قراءة الأصناف
function readItems() {
  return [...$("itemsContainer").querySelectorAll(".item-row")]
    .map(r => {
      const name = r.querySelector(".item-name").value.trim();
      const qty = Number(r.querySelector(".item-qty").value);
      const price = Number(r.querySelector(".item-price").value);

      return {
        name,
        qty,
        price,
        total: qty * price
      };
    });
}

// حساب الإجمالي
function calcTotal() {
  let total = 0;

  $("itemsContainer").querySelectorAll(".item-row").forEach(r => {
    const q = Number(r.querySelector(".item-qty").value) || 0;
    const p = Number(r.querySelector(".item-price").value) || 0;

    const amount = q * p;

    total += amount;

    r.querySelector(".item-total-field").value = money(amount);
  });

  $("grandTotal").textContent = money(total);
}

// حفظ الفاتورة
$("saveInvoiceBtn").onclick = saveInvoice;

async function saveInvoice() {
  const type = $("invoiceType").value;
  const items = readItems();

  if (
    !items.length ||
    items.some(x =>
      !x.name ||
      !Number.isFinite(x.qty) ||
      x.qty <= 0 ||
      !Number.isFinite(x.price) ||
      x.price < 0
    )
  ) {
    toast("راجع أسماء الأصناف والكميات والأسعار.");
    return;
  }

  const total = items.reduce((a, x) => a + x.total, 0);

  if (!Number.isFinite(total)) {
    toast("هناك قيمة غير صحيحة.");
    return;
  }

  // التأكد من توفر الكمية عند البيع
  if (type === "sell") {
    const stock = getStock(editingId);
    const needed = {};

    items.forEach(x => {
      const key = normalizeName(x.name);
      needed[key] = (needed[key] || 0) + x.qty;
    });

    for (const [key, qty] of Object.entries(needed)) {
      const available = stock[key]?.remaining || 0;

      if (qty > available + 0.000001) {
        toast(
          `الكمية غير كافية للصنف ${key}. المتاح ${grams(available)}`
        );
        return;
      }
    }
  }

  const data = {
    type,
    items,
    total,
    date: $("invoiceDate").value,
    notes: $("invoiceNotes").value.trim(),
    updatedAt: serverTimestamp()
  };

  try {
    loading(true);

    if (editingId) {
      await updateDoc(
        doc(db, "users", currentUser.uid, "invoices", editingId),
        data
      );

      toast("تم تعديل الفاتورة");
    } else {
      const counter = doc(
        db,
        "users",
        currentUser.uid,
        "meta",
        "counter"
      );

      const ref = doc(userInvoices());

      await runTransaction(db, async tx => {
        const c = await tx.get(counter);

        const previous = c.exists()
          ? Number(c.data().lastNumber) || 1000
          : 1000;

        const next = Math.max(previous, 1000) + 1;

        tx.set(counter, {
          lastNumber: next
        }, {
          merge: true
        });

        tx.set(ref, {
          ...data,
          invoiceNo: next,
          createdAt: serverTimestamp()
        });
      });

      toast("تم حفظ الفاتورة بنجاح");
    }

    resetForm();
    showTab("invoices");

  } catch (e) {
    toast(errorText(e));
  } finally {
    loading(false);
  }
}

// عرض الفواتير والبحث
function renderInvoices() {
  const raw = $("invoiceSearch").value.trim();

  const list = invoices.filter(i =>
    !raw ||
    String(i.invoiceNo) === raw ||
    (i.items || []).some(x =>
      String(x.name || "").toLowerCase().includes(raw.toLowerCase())
    )
  );

  $("invoiceList").innerHTML = list.length
    ? list.map(i => `
      <div class="invoice-card">

        <div class="invoice-head">

          <div>
            <span class="invoice-number">
              فاتورة رقم #${i.invoiceNo}
            </span>

            <span class="type-pill ${i.type === "buy" ? "buy" : "sell"}">
              ${i.type === "buy" ? "شراء" : "بيع"}
            </span>

            <div class="invoice-meta">
              ${esc(i.date || "")} · ${(i.items || []).length} أصناف
            </div>
          </div>

          <div class="invoice-total">
            ${money(i.total)}
          </div>

        </div>

        <div class="actions" style="margin-top:12px">

          <button class="btn light"
            data-action="view"
            data-id="${i.id}">
            عرض
          </button>

          <button class="btn light"
            data-action="edit"
            data-id="${i.id}">
            تعديل
          </button>

          <button class="btn light"
            data-action="print"
            data-id="${i.id}">
            طباعة / PDF
          </button>

          <button class="btn danger"
            data-action="delete"
            data-id="${i.id}">
            حذف
          </button>

        </div>

      </div>
    `).join("")
    : '<div class="panel empty">لا توجد فاتورة بهذا الرقم</div>';
}

$("invoiceSearch").oninput = renderInvoices;

// أزرار الفواتير
$("invoiceList").onclick = async e => {
  const button = e.target.closest("button[data-action]");

  if (!button) return;

  const inv = invoices.find(x => x.id === button.dataset.id);

  if (!inv) return;

  const action = button.dataset.action;

  if (action === "view" || action === "print") {
    printInvoice(inv);
  }

  if (action === "edit") {
    editingId = inv.id;

    $("recordTitle").textContent =
      "تعديل الفاتورة #" + inv.invoiceNo;

    $("saveInvoiceBtn").textContent = "حفظ التعديلات";
    $("cancelEditBtn").style.display = "inline-block";

    $("invoiceType").disabled = true;
    $("invoiceType").value = inv.type;

    $("invoiceDate").value = inv.date || todayDate();
    $("invoiceNotes").value = inv.notes || "";

    $("itemsContainer").innerHTML = "";

    (inv.items || []).forEach(addItem);

    showTab("record");
  }

  if (action === "delete") {
    if (!confirm(`هل تريد حذف الفاتورة رقم ${inv.invoiceNo}؟`)) {
      return;
    }

    try {
      loading(true);

      await deleteDoc(
        doc(db, "users", currentUser.uid, "invoices", inv.id)
      );

      toast("تم حذف الفاتورة");

    } catch (err) {
      toast(errorText(err));
    } finally {
      loading(false);
    }
  }
};

// طباعة الفاتورة
function printInvoice(inv) {
  const rows = (inv.items || []).map((x, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${esc(x.name)}</td>
      <td>${grams(x.qty)}</td>
      <td>${money(x.price)}</td>
      <td>${money(x.total)}</td>
    </tr>
  `).join("");

  $("invoicePrint").innerHTML = `
    <div style="text-align:center;border-bottom:2px solid #b28a50;padding-bottom:15px">

      <div style="font:38px Georgia;color:#a27a43;letter-spacing:5px">
        VELORE
      </div>

      <div style="letter-spacing:4px;font-size:11px">
        FRAGRANCES
      </div>

      <h2 style="margin-top:20px">
        فاتورة ${inv.type === "buy" ? "شراء" : "بيع"}
      </h2>

    </div>

    <div style="display:flex;justify-content:space-between;margin:20px 0">
      <b>رقم الفاتورة: #${inv.invoiceNo}</b>
      <b>التاريخ: ${esc(inv.date || "")}</b>
    </div>

    <table style="width:100%;border-collapse:collapse">

      <thead>
        <tr>
          <th>م</th>
          <th>الصنف</th>
          <th>الكمية</th>
          <th>سعر الجرام</th>
          <th>المبلغ</th>
        </tr>
      </thead>

      <tbody>${rows}</tbody>

    </table>

    <div style="text-align:left;font-size:21px;font-weight:bold;margin-top:25px">
      الإجمالي: ${money(inv.total)}
    </div>

    ${inv.notes ? `<p>ملاحظات: ${esc(inv.notes)}</p>` : ""}

    <div style="text-align:center;margin-top:65px;color:#987447">
      Velore Fragrances · شكراً لتعاملكم معنا
    </div>
  `;

  window.print();
}

// تشغيل النموذج عند فتح التطبيق
$("invoiceDate").value = todayDate();
resetForm();
showTab("home");


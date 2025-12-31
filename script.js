// --- Storage & State Management ---

const STORAGE_KEY = 'nuptial_list_data';
let appState = {
    meta: {
        activeListId: null
    },
    lists: {}
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadAppState();

    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('service-worker.js')
            .then(reg => console.log('SW registered!', reg))
            .catch(err => console.log('SW failed', err));
    }

    if (!appState.meta.activeListId) {
        createNewList(false); // Create default if none exists
    } else {
        renderActiveList();
    }
});

function loadAppState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
        try {
            appState = JSON.parse(raw);
            if (!appState.lists) appState.lists = {}; // Migration safety
        } catch (e) {
            console.error("Corrupt storage", e);
            localStorage.removeItem(STORAGE_KEY);
        }
    }
}

function saveAppState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
    updateSaveStatus('تم الحفظ');
}

function updateSaveStatus(msg) {
    const el = document.getElementById('save-status');
    if (el) {
        el.innerText = msg;
        setTimeout(() => el.innerText = '', 2000);
    }
}

// --- List Management ---

function createNewList(promptUser = true) {
    let listName = "قائمة جديدة";
    if (promptUser) {
        const input = prompt("أدخل اسم القائمة الجديدة:", "قائمة منقولات ...");
        if (input === null) return; // Cancelled
        listName = input.trim() || listName;
    }

    const newListId = generateId();
    const newList = {
        id: newListId,
        name: listName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        categories: [] // Empty start
    };

    appState.lists[newListId] = newList;
    switchToList(newListId);

    // Add one default category for new lists
    addCategory();
}

function switchToList(listId) {
    appState.meta.activeListId = listId;
    saveAppState();
    renderActiveList();
    // Close modal if open
    closeListsModal();
}

function renderActiveList() {
    const container = document.getElementById('categories-container');
    container.innerHTML = ''; // Clear current UI

    const activeId = appState.meta.activeListId;
    const listData = appState.lists[activeId];

    if (!listData) {
        // Fallback
        createNewList(false);
        return;
    }

    // Update Header Title or similar (Optional, but good for UI)
    // For now we just render the content.

    if (listData.categories && listData.categories.length > 0) {
        listData.categories.forEach(cat => {
            renderCategory(cat);
        });
    } else {
        // Empty list? Maybe add one blank category
        // But if it's truly empty, render nothing? 
        // Better to have at least one.
        if (!listData.categories) listData.categories = []; // Safety
        // If it's a fresh load of empty list from storage?
        // Let's assume AddCategory handles pushing to state.
    }

    calculateTotals();
}

function openListsModal() {
    const modal = document.getElementById('lists-modal');
    const container = document.getElementById('saved-lists-container');
    container.innerHTML = '';

    const listIds = Object.keys(appState.lists);

    if (listIds.length === 0) {
        container.innerHTML = '<p style="text-align: center;">لا توجد قوائم.</p>';
    } else {
        listIds.forEach(id => {
            const list = appState.lists[id];
            const date = new Date(list.updatedAt || list.createdAt).toLocaleDateString('ar-EG');
            const isActive = id === appState.meta.activeListId;

            const div = document.createElement('div');
            div.className = 'saved-list-item';
            div.style.borderColor = isActive ? '#d4af37' : '#ddd';
            div.style.backgroundColor = isActive ? '#fffbea' : '#f8f9fa';

            div.innerHTML = `
                <div class="saved-list-info" onclick="switchToList('${id}')">
                    <span class="saved-list-name">${list.name} ${isActive ? '(الحالية)' : ''}</span>
                    <span class="saved-list-date">${date}</span>
                </div>
                <div class="saved-list-actions">
                    <button class="btn btn-secondary" onclick="renameList('${id}')"><i class="fa-solid fa-pen"></i></button>
                    ${listIds.length > 1 ? `<button class="btn btn-danger" onclick="deleteList('${id}')"><i class="fa-solid fa-trash"></i></button>` : ''}
                </div>
            `;
            container.appendChild(div);
        });
    }

    modal.classList.add('show');
}

function closeListsModal() {
    document.getElementById('lists-modal').classList.remove('show');
}

function renameList(id) {
    const list = appState.lists[id];
    const newName = prompt("اسم القائمة:", list.name);
    if (newName && newName.trim()) {
        list.name = newName.trim();
        list.updatedAt = new Date().toISOString();
        saveAppState();
        openListsModal(); // Refresh UI
    }
}

function deleteList(id) {
    if (confirm("هل أنت متأكد من حذف هذه القائمة؟")) {
        delete appState.lists[id];
        // If we deleted the active one, switch to another
        if (appState.meta.activeListId === id) {
            const remaining = Object.keys(appState.lists);
            if (remaining.length > 0) {
                switchToList(remaining[0]);
            } else {
                createNewList(false);
            }
        } else {
            saveAppState();
            openListsModal(); // Refresh UI
        }
    }
}


// --- DOM Generators with State Binding ---

let categoryCount = 0; // Legacy counter, can be replaced by state length

function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

function addCategory() {
    // Only Create DOM, saving happens via update events
    // But actually, we need to PUSH to state if this is a NEW category action
    // Distinguish between Reference Render (Load) vs New Action

    // Simplification: We will manipulate the DOM, and "SaveState" will scrape the DOM.
    // This allows us to keep the existing DOM logic mostly intact!
    // We just need `calculateTotals` to trigger `saveFromDOM`.

    // However, `renderActiveList` calls `renderCategory` which should NOT push new state.
    // So split `addCategory` (User Action) from `renderCategory` (DOM Builder).

    const catId = generateId();
    const defaultTitle = `القسم ${document.querySelectorAll('.category-card').length + 1}`;

    // Update State
    const activeList = appState.lists[appState.meta.activeListId];
    if (activeList) {
        if (!activeList.categories) activeList.categories = [];
        activeList.categories.push({
            id: catId,
            title: defaultTitle,
            items: []
        });
        saveAppState();
    }

    renderCategory({ id: catId, title: defaultTitle, items: [] });
}

function renderCategory(catData) {
    const container = document.getElementById('categories-container');
    const catId = catData.id;

    const categoryCard = document.createElement('div');
    categoryCard.className = 'category-card';
    categoryCard.id = `cat-${catId}`;

    categoryCard.innerHTML = `
        <div class="category-header">
            <input type="text" class="category-title-input" value="${catData.title}" placeholder="اسم القسم (مثال: المطبخ)" onchange="updateCategoryTitle('${catId}', this.value)">
            <div class="category-totals">
                <span class="cat-total-badge">مجموع القسم: <strong id="sum-${catId}">0</strong></span>
                <span class="cat-total-badge" style="background-color: #e3f2fd; color: #1565c0;">تراكمي: <strong id="cum-${catId}">0</strong></span>
                <button class="btn btn-danger" onclick="removeCategory('${catId}')" title="حذف القسم"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>
        <div class="items-list" id="list-${catId}">
            <!-- Items go here -->
        </div>
        <div class="add-item-btn-wrapper">
            <button class="btn btn-add-item" onclick="addItem('${catId}')">
                <i class="fa-solid fa-plus-circle"></i> إضافة عنصر
            </button>
        </div>
    `;

    container.appendChild(categoryCard);

    // Render Items
    if (catData.items) {
        catData.items.forEach(item => {
            renderItem(catId, item);
        });
    }
}

function updateCategoryTitle(catId, newTitle) {
    const list = appState.lists[appState.meta.activeListId];
    const cat = list.categories.find(c => c.id === catId);
    if (cat) {
        cat.title = newTitle;
        saveAppState();
    }
}


// Modal Logic
let categoryToDelete = null;

function removeCategory(catId) {
    categoryToDelete = catId;
    const modal = document.getElementById('delete-modal');
    modal.classList.add('show');
}

function closeModal() {
    const modal = document.getElementById('delete-modal');
    modal.classList.remove('show');
    categoryToDelete = null;
}

// Handle Modal Confirm
document.getElementById('confirm-delete-btn').addEventListener('click', () => {
    if (categoryToDelete) {
        // Update State
        const list = appState.lists[appState.meta.activeListId];
        if (list) {
            list.categories = list.categories.filter(c => c.id !== categoryToDelete);
            saveAppState();
        }

        // DOM Update
        const cat = document.getElementById(`cat-${categoryToDelete}`);
        if (cat) {
            cat.remove();
            calculateTotals();
        }
        closeModal();
    }
});

// Close modal when clicking outside
window.onclick = function (event) {
    const modal = document.getElementById('delete-modal');
    if (event.target == modal) {
        closeModal();
    }
    // Existing export menu close logic
    if (!event.target.matches('.btn-export') && !event.target.matches('.btn-export *')) {
        const menu = document.getElementById('export-menu');
        if (menu && menu.classList.contains('show')) {
            menu.classList.remove('show');
        }
    }
}


function addItem(catId) {
    // User Action or programmatic add?
    // We need to support state updates.

    const itemId = generateId();
    const newItem = {
        id: itemId,
        name: '',
        desc: '',
        cost: ''
    };

    // Update State
    const list = appState.lists[appState.meta.activeListId];
    const cat = list.categories.find(c => c.id === catId);
    if (cat) {
        if (!cat.items) cat.items = [];
        cat.items.push(newItem);
        saveAppState();
    }

    renderItem(catId, newItem);
}

function renderItem(catId, itemData) {
    const listContainer = document.getElementById(`list-${catId}`);

    const row = document.createElement('div');
    row.className = 'item-row';
    row.id = `item-${itemData.id}`;
    row.innerHTML = `
        <input type="text" class="form-input" placeholder="اسم العنصر (مثال: ثلاجة)" value="${itemData.name}" oninput="updateItem('${catId}', '${itemData.id}', 'name', this.value)">
        <input type="text" class="form-input" placeholder="الوصف (الموديل، اللون، الملاحقات...)" value="${itemData.desc}" oninput="updateItem('${catId}', '${itemData.id}', 'desc', this.value)">
        <input type="number" class="form-input item-cost" placeholder="القيمة" value="${itemData.cost}" oninput="updateItem('${catId}', '${itemData.id}', 'cost', this.value); calculateTotals()" min="0" step="any" />
        <button class="btn btn-danger" onclick="removeItem('${catId}', '${itemData.id}')" title="حذف"><i class="fa-solid fa-times"></i></button>
    `;

    listContainer.appendChild(row);
}

function updateItem(catId, itemId, field, value) {
    const list = appState.lists[appState.meta.activeListId];
    const cat = list.categories.find(c => c.id === catId);
    if (cat && cat.items) {
        const item = cat.items.find(i => i.id === itemId);
        if (item) {
            item[field] = value;
            // Debounce formatting for cost if strictly needed, but raw string is fine for inputs
            // Autosave?
            // Debouncing save here is smart to avoid hammering storage on keystrokes
            // For now, simple save.
            saveAppState(); // Excessive for every keystroke? Maybe. But safe.
        }
    }
}

function removeItem(catId, itemId) {
    // Remove from State
    const list = appState.lists[appState.meta.activeListId];
    const cat = list.categories.find(c => c.id === catId);
    if (cat && cat.items) {
        cat.items = cat.items.filter(i => i.id !== itemId);
        saveAppState();
    }

    // Remove from DOM
    const item = document.getElementById(`item-${itemId}`);
    if (item) item.remove();

    calculateTotals();
}


function calculateTotals() {
    const categories = document.querySelectorAll('.category-card');
    let grandTotal = 0;

    categories.forEach((cat) => {
        const catId = cat.id.replace('cat-', '');
        const costInputs = cat.querySelectorAll('.item-cost'); // Fixed: querySelectorAll

        // 1. Calculate Category Sum
        let catSum = 0;
        costInputs.forEach(input => {
            const val = parseFloat(input.value) || 0;
            catSum += val;
        });

        // Update Category Sum Display
        document.getElementById(`sum-${catId}`).innerText = catSum.toLocaleString('en-US');

        // 2. Accumulate Grand Total (Logic for Cumulative Sum needs pass-through)
        grandTotal += catSum;

        // Store the running total up to this point for this category in a data attribute
        // But wait, the "Current Category + All Previous" logic depends on DOM order.
        // We are iterating in DOM order using querySelectorAll, so `grandTotal` IS the cumulative sum at this point in the loop.
        document.getElementById(`cum-${catId}`).innerText = grandTotal.toLocaleString('en-US');
    });

    // 3. Update Global Grand Total
    document.getElementById('grand-total').innerText = grandTotal.toLocaleString('en-US');
}

/* Export Functions */

function toggleExportMenu() {
    const menu = document.getElementById('export-menu');
    menu.classList.toggle('show');
}

// Window onclick is handled above now to merge logic

function getExportData() {
    // Helper to scrape data from DOM in strict order
    const categories = document.querySelectorAll('.category-card');
    const data = [];
    let grandTotal = 0;

    categories.forEach(cat => {
        const title = cat.querySelector('.category-title-input').value;
        const rows = cat.querySelectorAll('.item-row');
        let catSum = 0;

        const items = [];
        rows.forEach(row => {
            const inputs = row.querySelectorAll('input');
            const name = inputs[0].value;
            const desc = inputs[1].value;
            const cost = parseFloat(inputs[2].value) || 0;
            // Only add if has content
            if (name || desc || cost > 0) {
                catSum += cost;
                items.push({ name, desc, cost });
            }
        });

        grandTotal += catSum;

        data.push({
            title: title,
            items: items,
            total: catSum,
            runningTotal: grandTotal
        });
    });

    return { categories: data, grandTotal: grandTotal };
}

function exportToExcel() {
    const { categories, grandTotal } = getExportData();

    const ws_data = [
        ['اسم الصنف', 'الوصف', 'القيمة', 'القسم'] // Header
    ];

    categories.forEach(cat => {
        // Category Header Row
        ws_data.push([cat.title, '', '', '']);

        cat.items.forEach(item => {
            ws_data.push([item.name, item.desc, item.cost, cat.title]);
        });

        // Category Subtotal
        ws_data.push(['مجموع ' + cat.title, '', cat.total, '']);
    });

    ws_data.push([]); // Spacer
    ws_data.push(['المجموع الكلي النهائي', '', grandTotal, '']);

    ws_data.push([]);
    ws_data.push([]);

    // Detailed Footer
    ws_data.push(['الطرف الأول (الزوج)', '', '', 'الشاهد']);
    ws_data.push(['الاسم:', '', '', 'اسم الشاهد:']);
    ws_data.push(['الرقم القومي:', '', '', 'الرقم القومي:']);
    ws_data.push(['التوقيع:', '', '', 'التوقيع:']);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(ws_data);

    // Set column widths
    ws['!cols'] = [{ wch: 30 }, { wch: 40 }, { wch: 15 }, { wch: 20 }];

    XLSX.utils.book_append_sheet(wb, ws, "Menqolat");
    XLSX.writeFile(wb, "Nuptial_List.xlsx");
}

function exportToPDF() {
    // Generate a clean HTML structure for PDF
    const { categories, grandTotal } = getExportData();

    const printContainer = document.createElement('div');
    printContainer.className = 'print-container';
    printContainer.style.direction = 'rtl';
    printContainer.style.fontFamily = 'Cairo, sans-serif';
    printContainer.style.padding = '20px';

    let html = `
        <h2 style="text-align: center; margin-bottom: 20px;">قائمة منقولات زوجية</h2>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 14px;">
            <thead>
                <tr style="background-color: #f0f0f0;">
                    <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">القسم / الصنف</th>
                    <th style="border: 1px solid #ddd; padding: 8px; text-align: right;">الوصف</th>
                    <th style="border: 1px solid #ddd; padding: 8px; text-align: left;">القيمة</th>
                </tr>
            </thead>
            <tbody>
    `;

    categories.forEach(cat => {
        // Category Header Row
        html += `
            <tr style="background-color: #e3f2fd;">
                <td colspan="3" style="border: 1px solid #ddd; padding: 8px; font-weight: bold;">${cat.title}</td>
            </tr>
        `;

        cat.items.forEach(item => {
            html += `
                <tr>
                    <td style="border: 1px solid #ddd; padding: 8px;">${item.name}</td>
                    <td style="border: 1px solid #ddd; padding: 8px;">${item.desc}</td>
                    <td style="border: 1px solid #ddd; padding: 8px; text-align: left;">${item.cost.toLocaleString()}</td>
                </tr>
            `;
        });

        // Category Total
        html += `
            <tr style="background-color: #fafafa;">
                <td colspan="2" style="border: 1px solid #ddd; padding: 8px; text-align: left; font-weight: bold;">مجموع ${cat.title}</td>
                <td style="border: 1px solid #ddd; padding: 8px; text-align: left; font-weight: bold;">${cat.total.toLocaleString()}</td>
            </tr>
        `;
    });

    // Grand Total
    html += `
            <tr style="background-color: #2c3e50; color: white;">
                <td colspan="2" style="border: 1px solid #ddd; padding: 10px; text-align: left; font-weight: bold;">المجموع الكلي النهائي</td>
                <td style="border: 1px solid #ddd; padding: 10px; text-align: left; font-weight: bold;">${grandTotal.toLocaleString()} ج.م</td>
            </tr>
        </tbody>
    </table>

    <div style="margin-top: 50px; display: flex; justify-content: space-between; page-break-inside: avoid;">
        <div style="text-align: right; width: 45%;">
            <p style="margin-bottom: 10px;"><strong>الاسم (الزوج):</strong> ........................................</p>
            <p style="margin-bottom: 10px;"><strong>الرقم القومي:</strong> ........................................</p>
            <p style="margin-bottom: 10px;"><strong>التوقيع:</strong> .................................................</p>
        </div>
        <div style="text-align: right; width: 45%;">
            <p style="margin-bottom: 10px;"><strong>اسم الشاهد:</strong> .............................................</p>
            <p style="margin-bottom: 10px;"><strong>الرقم القومي:</strong> ........................................</p>
            <p style="margin-bottom: 10px;"><strong>التوقيع:</strong> .................................................</p>
        </div>
    </div>
    `;

    printContainer.innerHTML = html;
    document.body.appendChild(printContainer);

    const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: 'qayma_menqolat.pdf',
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().from(printContainer).set(opt).save().then(() => {
        document.body.removeChild(printContainer);
    });
}

function exportToWord() {
    const { categories, grandTotal } = getExportData();

    const header = "<html xmlns:o='urn:schemas-microsoft-com:office:office' " +
        "xmlns:w='urn:schemas-microsoft-com:office:word' " +
        "xmlns='http://www.w3.org/TR/REC-html40'>" +
        "<head><meta charset='utf-8'><title>Export HTML to Word Document with JavaScript</title></head><body style='direction:rtl; font-family: Cairo, Arial, sans-serif;'>";

    let html = "<h2 style='text-align: center;'>قائمة منقولات زوجية</h2><table border='1' style='width:100%; border-collapse: collapse; text-align: right;'>";

    html += "<tr style='background-color: #f0f0f0;'><th>القسم / الصنف</th><th>الوصف</th><th style='text-align: left;'>القيمة</th></tr>";

    categories.forEach(cat => {
        html += `<tr style='background-color: #e3f2fd;'><td colspan='3'><strong>${cat.title}</strong></td></tr>`;

        cat.items.forEach(item => {
            html += `<tr><td>${item.name}</td><td>${item.desc}</td><td style='text-align: left;'>${item.cost.toLocaleString()}</td></tr>`;
        });

        html += `<tr style='background-color: #fafafa;'><td colspan='2'><strong>مجموع ${cat.title}</strong></td><td style='text-align: left;'><strong>${cat.total.toLocaleString()}</strong></td></tr>`;
    });

    html += `<tr style='background-color: #333; color: white;'><td colspan='2'><strong>المجموع الكلي النهائي</strong></td><td style='text-align: left;'><strong>${grandTotal.toLocaleString()} ج.م</strong></td></tr>`;
    html += "</table>";

    // Footer Table
    html += `
    <br><br><br>
    <table style="width: 100%; border: none;">
        <tr>
            <td style="text-align: right; width: 50%; vertical-align: top;">
                <p><strong>الاسم (الزوج):</strong> ...............................</p>
                <p><strong>الرقم القومي:</strong> .................................</p>
                <p><strong>التوقيع:</strong> ......................................</p>
            </td>
            <td style="text-align: right; width: 50%; vertical-align: top;">
                <p><strong>اسم الشاهد:</strong> ...................................</p>
                <p><strong>الرقم القومي:</strong> .................................</p>
                <p><strong>التوقيع:</strong> ......................................</p>
            </td>
        </tr>
    </table>
    `;

    const footer = "</body></html>";
    const sourceHTML = header + html + footer;

    const source = 'data:application/vnd.ms-word;charset=utf-8,' + encodeURIComponent(sourceHTML);
    const fileDownload = document.createElement("a");
    document.body.appendChild(fileDownload);
    fileDownload.href = source;
    document.body.removeChild(fileDownload);
}

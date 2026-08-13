(function () {
    'use strict';

    // ============ Constants / Keys (match existing project exactly) ============
    const AUTH_KEY = 'wms_auth_session';
    const LOGIN_PAGE = 'login.html';
    const CURRENCY = 'ل.س';

    const KEYS = {
        warehouses: 'warehouses',
        suppliers: 'crm_suppliers',
        purchases: 'crm_purchases',
        salesLeads: 'sales_leads',
        salesInvoices: 'sales_invoices',
        inventory: 'inventory',
        materials: 'materials',
        cashFundTransactions: 'cash_fund_transactions'
    };

    const ADMIN_RESERVED_USERNAME = 'admin';

    // ============ Global State ============
    const state = {
        warehouses: [],
        suppliers: [],
        purchases: [],
        salesLeads: [],
        salesInvoices: [],
        inventory: [],
        materials: [],
        cashFundTx: [],
        selectedWarehouseId: null
    };

    // ============ Utilities ============
    function safeParse(raw, fallback) {
        if (raw == null) return fallback;
        try {
            const parsed = JSON.parse(raw);
            if (parsed === null || parsed === undefined) return fallback;
            return parsed;
        } catch (e) {
            return fallback;
        }
    }

    function loadLS(key, fallback) {
        const v = localStorage.getItem(key);
        return safeParse(v, fallback);
    }

    function saveLS(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function nf(num) {
        const n = Number(num) || 0;
        // Fixed 2-decimal formatted with thousands separators.
        // locale en-US is used to guarantee ENGLISH DIGITS and period as decimal separator.
        return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function fmtDate(iso) {
        if (!iso) return '—';
        try {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return String(iso);
            // Build with en-US formatting to guarantee ENGLISH DIGITS (0-9) everywhere.
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mi = String(d.getMinutes()).padStart(2, '0');
            return `${yyyy}/${mm}/${dd}  ${hh}:${mi}`;
        } catch (e) { return String(iso); }
    }

    function belongsToWarehouse(record, warehouseId) {
        if (warehouseId == null || warehouseId === '') return false;
        const rid = (record && record.warehouseId !== undefined && record.warehouseId !== null)
            ? record.warehouseId
            : null;
        return String(rid) === String(warehouseId);
    }

    function emptyNode(text, icon) {
        return `
            <div class="empty-state">
                <div class="empty-icon">${icon || 'ℹ️'}</div>
                <p class="empty-text">${text}</p>
            </div>
        `;
    }

    function generateUniqueWarehouseId() {
        const existing = new Set(state.warehouses.map(w => Number(w.id)).filter(n => !isNaN(n) && isFinite(n) && n > 0));
        let candidate = 1;
        while (existing.has(candidate)) candidate += 1;
        return candidate;
    }

    // ============ Auth ============
    function getSession() {
        return safeParse(sessionStorage.getItem(AUTH_KEY), null);
    }

    function enforceAdmin() {
        const session = getSession();
        if (!session || session.role !== 'admin') {
            sessionStorage.removeItem(AUTH_KEY);
            window.location.replace(LOGIN_PAGE);
            return false;
        }
        const usernameEl = document.getElementById('admin-username');
        if (usernameEl) usernameEl.textContent = session.username || 'admin';
        return true;
    }

    function doLogout() {
        sessionStorage.removeItem(AUTH_KEY);
        window.location.replace(LOGIN_PAGE);
    }

    // ============ Load data ============
    function loadAllData() {
        state.warehouses = loadLS(KEYS.warehouses, []);
        state.suppliers = loadLS(KEYS.suppliers, []);
        state.purchases = loadLS(KEYS.purchases, []);
        state.salesLeads = loadLS(KEYS.salesLeads, []);
        state.salesInvoices = loadLS(KEYS.salesInvoices, []);
        state.inventory = loadLS(KEYS.inventory, []);
        state.materials = loadLS(KEYS.materials, []);
        state.cashFundTx = loadLS(KEYS.cashFundTransactions, []);
        // NEVER seed default warehouses here. Admin is the ONLY source.
        if (!Array.isArray(state.warehouses)) state.warehouses = [];
    }

    // ============ Section 0: CREATE / EDIT WAREHOUSE ============
    function readFormValues() {
        const tryEl = function (id) {
            const el = document.getElementById(id);
            return el ? (el.value || '') : '';
        };
        return {
            name: (tryEl('warehouse-name')).trim(),
            username: (tryEl('warehouse-username')).trim(),
            password: tryEl('warehouse-password'),
            location: (tryEl('warehouse-location')).trim(),
            manager: (tryEl('warehouse-manager')).trim(),
            phone: (tryEl('warehouse-phone')).trim(),
            email: (tryEl('warehouse-email')).trim(),
            address: (tryEl('warehouse-address')).trim(),
            description: (tryEl('warehouse-description')).trim(),
            notes: (tryEl('warehouse-notes')).trim()
        };
    }

    function setFormValues(wh) {
        const idEl = document.getElementById('warehouse-id');
        if (idEl) idEl.value = wh && wh.id ? wh.id : '';
        const nEl = document.getElementById('warehouse-name');
        if (nEl) nEl.value = wh ? (wh.name || '') : '';
        const mEl = document.getElementById('warehouse-manager');
        if (mEl) mEl.value = wh ? (wh.manager || '') : '';
        const uEl = document.getElementById('warehouse-username');
        if (uEl) uEl.value = wh ? (wh.username || '') : '';
        const pEl = document.getElementById('warehouse-password');
        if (pEl) pEl.value = wh ? (wh.password || '') : '';
        const locEl = document.getElementById('warehouse-location');
        if (locEl) locEl.value = wh ? (wh.location || '') : '';
        const phEl = document.getElementById('warehouse-phone');
        if (phEl) phEl.value = wh ? (wh.phone || '') : '';
        const eEl = document.getElementById('warehouse-email');
        if (eEl) eEl.value = wh ? (wh.email || '') : '';
        const aEl = document.getElementById('warehouse-address');
        if (aEl) aEl.value = wh ? (wh.address || '') : '';
        const dEl = document.getElementById('warehouse-description');
        if (dEl) dEl.value = wh ? (wh.description || '') : '';
        const nnEl = document.getElementById('warehouse-notes');
        if (nnEl) nnEl.value = wh ? (wh.notes || '') : '';

        const label = document.getElementById('warehouse-submit-label');
        if (label) label.textContent = (wh && wh.id) ? 'حفظ التعديلات' : 'إضافة المستودع';
    }

    function resetWarehouseForm(showSuccess) {
        setFormValues(null);
        document.getElementById('warehouse-form').reset();
        document.getElementById('warehouse-id').value = '';
        const label = document.getElementById('warehouse-submit-label');
        if (label) label.textContent = 'إضافة المستودع';
        if (!showSuccess) return;
    }

    function showFormError(msg) {
        const err = document.getElementById('warehouse-form-error');
        const succ = document.getElementById('warehouse-form-success');
        if (err) err.textContent = msg || '';
        if (succ) succ.textContent = '';
    }

    function showFormSuccess(msg) {
        const err = document.getElementById('warehouse-form-error');
        const succ = document.getElementById('warehouse-form-success');
        if (err) err.textContent = '';
        if (succ) succ.textContent = msg || '';
    }

    function validateWarehouse(values, editingId) {
        const errors = [];
        if (!values.name) errors.push('اسم المستودع مطلوب.');
        if (!values.manager) errors.push('اسم المسؤول مطلوب.');
        if (!values.username) errors.push('اسم المستخدم مطلوب.');
        if (!values.password) errors.push('كلمة السر مطلوبة.');
        if (values.username && values.username.toLowerCase() === ADMIN_RESERVED_USERNAME) {
            errors.push('اسم المستخدم "admin" محجوز لمدير النظام.');
        }
        if (values.username) {
            const taken = state.warehouses.find(w =>
                String(w.username).toLowerCase() === String(values.username).toLowerCase() &&
                String(w.id) !== String(editingId || '')
            );
            if (taken) errors.push('اسم المستخدم مستخدم من قبل مستودع آخر.');
        }
        return errors;
    }

    function onWarehouseFormSubmit(event) {
        event.preventDefault();
        const editingIdRaw = (document.getElementById('warehouse-id').value || '').trim();
        const editingId = editingIdRaw ? editingIdRaw : null;
        const values = readFormValues();
        const errors = validateWarehouse(values, editingId);
        if (errors.length > 0) {
            showFormError(errors.join(' '));
            return;
        }

        if (editingId) {
            const idx = state.warehouses.findIndex(w => String(w.id) === String(editingId));
            if (idx === -1) {
                showFormError('تعذر العثور على المستودع المطلوب للتعديل.');
                return;
            }
            const original = state.warehouses[idx];
            state.warehouses[idx] = {
                ...original,
                name: values.name,
                manager: values.manager,
                username: values.username,
                password: values.password,
                location: values.location || original.location || '',
                phone: values.phone || original.phone || '',
                email: values.email || original.email || '',
                address: values.address || original.address || '',
                description: values.description || original.description || '',
                notes: values.notes || original.notes || '',
                updatedAt: new Date().toISOString()
            };
            saveLS(KEYS.warehouses, state.warehouses);
            showFormSuccess('تم تحديث بيانات المستودع وحساب تسجيل الدخول بنجاح.');
        } else {
            const newId = generateUniqueWarehouseId();
            const warehouse = {
                id: newId,
                name: values.name,
                manager: values.manager,
                username: values.username,
                password: values.password,
                location: values.location || '',
                phone: values.phone || '',
                email: values.email || '',
                address: values.address || '',
                description: values.description || '',
                notes: values.notes || '',
                createdAt: new Date().toISOString()
            };
            state.warehouses.push(warehouse);
            saveLS(KEYS.warehouses, state.warehouses);
            showFormSuccess('تم إنشاء المستودع وحفظ حساب تسجيل الدخول بنجاح.');
        }

        // Immediately update all UI sinks
        resetWarehouseForm(false);
        renderWarehousesTable();
        loadWarehouses();          // refresh filter dropdown
        renderOverallAnalysis();   // refresh warehouse-comparison table
        renderWarehouseAnalysisTable();
        updateWarehouseCounts();
        // If the currently selected warehouse was edited -> refresh info
        if (state.selectedWarehouseId != null) {
            renderWarehouseInfo();
            renderPurchaseRecords();
            renderInventory();
            renderSales();
            renderSuppliers();
        }
    }

    function onWarehouseResetClick() {
        resetWarehouseForm(false);
        showFormError('');
        showFormSuccess('');
    }

    function onEditWarehouseClick(id) {
        const wh = state.warehouses.find(w => String(w.id) === String(id));
        if (!wh) return;
        setFormValues(wh);
        showFormError('');
        showFormSuccess('');
        document.getElementById('section-warehouses').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('warehouse-name').focus();
    }

    function onDeleteWarehouseClick(id) {
        const wh = state.warehouses.find(w => String(w.id) === String(id));
        if (!wh) return;
        const name = wh.name || ('مستودع ' + wh.id);
        const ok = window.confirm(
            'هل أنت متأكد من حذف هذا المستودع؟\n' +
            'سيتم حذف المستودع "' + name + '" من قائمة المستودعات ولن يعود متاحاً للدخول.'
        );
        if (!ok) return;

        // SAFE DELETE — remove only the warehouse object (login account) + UI entries.
        // Historical records (purchases/sales/inventory items) are PRESERVED per the data-safety rule.
        state.warehouses = state.warehouses.filter(w => String(w.id) !== String(id));
        saveLS(KEYS.warehouses, state.warehouses);

        // If the deleted warehouse was the currently selected one, clear the selection.
        if (state.selectedWarehouseId != null && String(state.selectedWarehouseId) === String(id)) {
            state.selectedWarehouseId = null;
            const sel = document.getElementById('warehouse-select');
            if (sel) sel.value = '';
            const chip = document.getElementById('selected-warehouse-label');
            if (chip) chip.classList.add('hidden');
        }

        // Reset edit-form ONLY if it was holding the deleted warehouse.
        const editingIdField = document.getElementById('warehouse-id');
        if (editingIdField && String(editingIdField.value) === String(id)) {
            resetWarehouseForm(false);
            showFormError('');
            showFormSuccess('');
        }

        // Refresh every UI sink.
        updateWarehouseCounts();
        renderWarehousesTable();
        loadWarehouses();
        renderWarehouseInfo();
        renderPurchaseRecords();
        renderInventory();
        renderSales();
        renderSuppliers();
        renderOverallAnalysis();
        renderWarehouseAnalysisTable();
    }

    function renderWarehousesTable() {
        const container = document.getElementById('warehouses-table-container');
        const countBadge = document.getElementById('warehouses-table-count');
        if (!container) return;
        const list = state.warehouses;
        if (countBadge) countBadge.textContent = list.length + ' مستودع';
        if (list.length === 0) {
            container.innerHTML = emptyNode('لا توجد مستودعات مضافة حالياً.', '🏗️');
            return;
        }
        const rows = list.map(w => `
            <tr>
                <td><strong>${w.name || '—'}</strong></td>
                <td dir="ltr" style="text-align:right">${w.username || '—'}</td>
                <td dir="ltr" style="text-align:right">${w.password || '—'}</td>
                <td>${w.location || '—'}</td>
                <td>${w.manager || '—'}</td>
                <td>${w.phone || '—'}</td>
                <td>${w.email || '—'}</td>
                <td>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-table-edit" onclick="__adminEditWarehouse('${w.id}')">تعديل</button>
                        <button type="button" class="btn btn-table-delete" onclick="__adminDeleteWarehouse('${w.id}')">حذف</button>
                    </div>
                </td>
            </tr>
        `).join('');
        container.innerHTML = `
            <div class="table-wrapper">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>اسم المستودع</th>
                            <th>اسم المستخدم</th>
                            <th>كلمة المرور</th>
                            <th>الموقع</th>
                            <th>المسؤول</th>
                            <th>رقم الهاتف</th>
                            <th>البريد الإلكتروني</th>
                            <th>الإجراءات</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }

    function updateWarehouseCounts() {
        const badge1 = document.getElementById('warehouse-count-badge');
        const emptyHint = document.getElementById('warehouse-empty-hint');
        const n = state.warehouses.length;
        if (badge1) badge1.textContent = n + ' مستودع';
        if (emptyHint) {
            emptyHint.style.display = (n === 0) ? '' : 'none';
        }
    }

    // ============ Section 1: Warehouse filter + info ============
    function loadWarehouses() {
        const select = document.getElementById('warehouse-select');
        if (!select) return;
        const selected = state.selectedWarehouseId;
        if (state.warehouses.length === 0) {
            select.innerHTML = '<option value="">لا توجد مستودعات</option>';
            select.disabled = true;
            return;
        }
        select.disabled = false;
        select.innerHTML = '<option value="">اختر المستودع ▼</option>' +
            state.warehouses.map(w =>
                `<option value="${w.id}" ${String(selected) === String(w.id) ? 'selected' : ''}>${w.name}</option>`
            ).join('');
    }

    function handleWarehouseFilter() {
        const select = document.getElementById('warehouse-select');
        const label = document.getElementById('selected-warehouse-label');
        const val = (select && select.value) ? select.value : '';
        state.selectedWarehouseId = val === '' ? null : (isNaN(Number(val)) ? val : Number(val));

        const wh = findSelectedWarehouse();
        if (label) {
            if (wh) {
                label.textContent = 'المختار: ' + (wh.name || 'مستودع');
                label.classList.remove('hidden');
            } else {
                label.classList.add('hidden');
            }
        }

        renderWarehouseInfo();
        renderPurchaseRecords();
        renderInventory();
        renderSales();
        renderSuppliers();
    }

    function findSelectedWarehouse() {
        if (state.selectedWarehouseId == null) return null;
        return state.warehouses.find(w => String(w.id) === String(state.selectedWarehouseId)) || null;
    }

    function renderWarehouseInfo() {
        const root = document.getElementById('warehouse-info');
        if (!root) return;
        const wh = findSelectedWarehouse();
        if (!wh) {
            root.innerHTML = emptyNode('يرجى اختيار مستودع لعرض البيانات.', '🏢');
            return;
        }
        const item = (label, value) =>
            `<div class="warehouse-info-item"><span class="label">${label}</span><span class="value">${value || '—'}</span></div>`;

        root.innerHTML = `
            <div class="warehouse-info-grid">
                ${item('اسم المستودع', wh.name)}
                ${item('اسم المستخدم', wh.username)}
                ${item('كلمة المرور', wh.password)}
                ${item('الموقع', wh.location)}
                ${item('المسؤول', wh.manager)}
                ${item('رقم الهاتف', wh.phone)}
                ${item('البريد الإلكتروني', wh.email)}
                ${item('العنوان', wh.address)}
                ${item('الوصف', wh.description)}
                ${item('الملاحظات الإضافية', wh.notes)}
            </div>
        `;
    }

    // ============ Section 2: Purchase invoices ============
    function renderPurchaseRecords() {
        const root = document.getElementById('purchases-records');
        const countEl = document.getElementById('purchases-count');
        if (!root) return;

        const wh = findSelectedWarehouse();
        if (!wh) {
            if (countEl) countEl.textContent = '0 فاتورة';
            root.innerHTML = emptyNode('يرجى اختيار مستودع لعرض البيانات.', '🧾');
            return;
        }

        const purchases = state.purchases.filter(p => belongsToWarehouse(p, state.selectedWarehouseId));
        if (countEl) countEl.textContent = purchases.length + ' فاتورة';

        if (purchases.length === 0) {
            root.innerHTML = emptyNode('لا توجد فواتير شراء لهذا المستودع حتى الآن.', '🧾');
            return;
        }

        const rows = purchases.map(p => {
            const itemCount = Array.isArray(p.items) ? p.items.length : (p.productId ? 1 : 0);
            const status = (p.paymentMethod === 'cash')
                ? '<span class="status-pill ok">نقداً</span>'
                : (p.paymentMethod === 'deferred'
                    ? '<span class="status-pill warn">آجل</span>'
                    : '<span class="status-pill info">—</span>');
            return `
                <tr>
                    <td>${p.invoiceNum || p.id || '—'}</td>
                    <td>${p.supplier || '—'}</td>
                    <td>${fmtDate(p.date)}</td>
                    <td>${itemCount}</td>
                    <td class="badge-amount neg">${nf(p.totalCapitalCost || 0)} ${CURRENCY}</td>
                    <td>${status}</td>
                </tr>
            `;
        }).join('');

        root.innerHTML = `
            <div class="table-wrapper">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>رقم الفاتورة</th>
                            <th>المورد</th>
                            <th>التاريخ</th>
                            <th>عدد المنتجات</th>
                            <th>إجمالي الفاتورة</th>
                            <th>حالة الفاتورة</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }

    // ============ Section 3: Inventory ============
    function renderInventory() {
        const root = document.getElementById('inventory-records');
        const countEl = document.getElementById('inventory-count');
        if (!root) return;

        const wh = findSelectedWarehouse();
        if (!wh) {
            if (countEl) countEl.textContent = '0 صنف';
            root.innerHTML = emptyNode('يرجى اختيار مستودع لعرض البيانات.', '📦');
            return;
        }

        // STRICT: inventory items must carry this warehouse's warehouseId.
        // NO legacy-bucket mixing, NO null buckets — admin filters are strict.
        const stock = state.inventory.filter(i => belongsToWarehouse(i, state.selectedWarehouseId));

        if (countEl) countEl.textContent = stock.length + ' صنف';

        if (stock.length === 0) {
            root.innerHTML = emptyNode('المخزون لهذا المستودع فارغ حالياً.', '📦');
            return;
        }

        const rows = stock.map(i => {
            const mat = state.materials.find(m => String(m.id) === String(i.productId));
            const category = (i.category || (mat && mat.category) || '—');
            const qty = Number(i.quantity) || 0;
            const cap = Number(i.capitalPrice) || 0;
            const ret = Number(i.retailPrice) || 0;
            const value = qty * cap;
            const minThr = (i.minThreshold !== undefined) ? Number(i.minThreshold) : 5;
            let status = '<span class="status-pill ok">متوفر</span>';
            if (qty <= 0) status = '<span class="status-pill danger">نفذ</span>';
            else if (qty < minThr) status = '<span class="status-pill warn">حرج</span>';

            return `
                <tr>
                    <td>${i.productName || (mat && mat.name) || '—'}</td>
                    <td>${category}</td>
                    <td>${qty}</td>
                    <td class="badge-amount neu">${nf(cap)} ${CURRENCY}</td>
                    <td class="badge-amount neu">${nf(ret)} ${CURRENCY}</td>
                    <td class="badge-amount pos">${nf(value)} ${CURRENCY}</td>
                    <td>${status}</td>
                </tr>
            `;
        }).join('');

        root.innerHTML = `
            <div class="table-wrapper">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>اسم المنتج</th>
                            <th>التصنيف</th>
                            <th>الكمية</th>
                            <th>سعر الشراء</th>
                            <th>سعر البيع</th>
                            <th>قيمة المخزون</th>
                            <th>الحالة</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }

    // ============ Section 4: Sales ============
    function resolveSalesProducts(saleInvoice) {
        // Resolve the actual product names stored on this transaction.
        // 1) Prefer invoice.items (multi-product sale).
        // 2) Fall back to legacy single-product fields: productId / productName.
        // 3) Cross-reference productId against materials + inventory records to find a name.
        const names = [];
        const seen = new Set();
        const pushName = function (name) {
            if (!name) return;
            const n = String(name).trim();
            if (!n) return;
            if (seen.has(n)) return;
            seen.add(n);
            names.push(n);
        };

        if (Array.isArray(saleInvoice.items) && saleInvoice.items.length) {
            for (const it of saleInvoice.items) {
                let name = it.productName;
                if (!name && it.productId) {
                    const mat = state.materials.find(m => String(m.id) === String(it.productId));
                    if (mat) name = mat.name;
                    if (!name) {
                        const invLine = state.inventory.find(x => String(x.productId) === String(it.productId));
                        if (invLine) name = invLine.productName;
                    }
                }
                pushName(name);
            }
        }

        if (names.length === 0) {
            let fallbackName = saleInvoice.productName;
            if (!fallbackName && saleInvoice.productId) {
                const mat = state.materials.find(m => String(m.id) === String(saleInvoice.productId));
                if (mat) fallbackName = mat.name;
                if (!fallbackName) {
                    const invLine = state.inventory.find(x => String(x.productId) === String(saleInvoice.productId));
                    if (invLine) fallbackName = invLine.productName;
                }
            }
            pushName(fallbackName);
        }

        // If absolutely nothing resolves, show a placeholder consistent with the rest of the UI.
        return names.length ? names : ['—'];
    }

    function renderSales() {
        const root = document.getElementById('sales-records');
        const countEl = document.getElementById('sales-count');
        if (!root) return;

        const wh = findSelectedWarehouse();
        if (!wh) {
            if (countEl) countEl.textContent = '0 عملية';
            root.innerHTML = emptyNode('يرجى اختيار مستودع لعرض البيانات.', '💳');
            return;
        }

        const sales = state.salesInvoices.filter(s => belongsToWarehouse(s, state.selectedWarehouseId));
        if (countEl) countEl.textContent = sales.length + ' عملية';

        if (sales.length === 0) {
            root.innerHTML = emptyNode('لا توجد عمليات مبيعات لهذا المستودع حتى الآن.', '💳');
            return;
        }

        const rows = sales.map(s => {
            const lead = s.leadId ? state.salesLeads.find(l => String(l.id) === String(s.leadId)) : null;
            const method = s.paymentMethod || '—';
            const productLines = resolveSalesProducts(s);
            const productHtml = productLines.length === 1
                ? productLines[0]
                : productLines.map(n => `<div style="margin-bottom:2px;">${n}</div>`).join('');
            let statusPill = '<span class="status-pill info">—</span>';
            if (method === 'كاش' || method === 'شام كاش') statusPill = '<span class="status-pill ok">نقداً</span>';
            else if (method && /آجل|تقسيط|deferred/i.test(method)) statusPill = '<span class="status-pill warn">آجل</span>';
            else if (method) statusPill = '<span class="status-pill info">' + method + '</span>';
            return `
                <tr>
                    <td>${s.invoiceNumber || s.id || '—'}</td>
                    <td>${s.customerName || (lead && lead.customerName) || '—'}</td>
                    <td>${productHtml}</td>
                    <td>${fmtDate(s.date || (lead && lead.date))}</td>
                    <td class="badge-amount pos">${nf(s.total || 0)} ${CURRENCY}</td>
                    <td>${statusPill}</td>
                </tr>
            `;
        }).join('');

        root.innerHTML = `
            <div class="table-wrapper">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>رقم العملية</th>
                            <th>العميل</th>
                            <th>المنتج</th>
                            <th>التاريخ</th>
                            <th>قيمة المبيعات</th>
                            <th>الحالة</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }

    // ============ Section 5: Suppliers (derived from selected warehouse purchases only) ============
    function renderSuppliers() {
        const root = document.getElementById('suppliers-records');
        const countEl = document.getElementById('suppliers-count');
        if (!root) return;

        const wh = findSelectedWarehouse();
        if (!wh) {
            if (countEl) countEl.textContent = '0 مورد';
            root.innerHTML = emptyNode('يرجى اختيار مستودع لعرض البيانات.', '🤝');
            return;
        }

        const purchases = state.purchases.filter(p => belongsToWarehouse(p, state.selectedWarehouseId));
        const supplierMap = new Map();

        for (const p of purchases) {
            const key = p.supplierId || ('name:' + (p.supplier || ''));
            if (!key || key === 'name:') continue;
            if (!supplierMap.has(key)) {
                const supplierObj = (p.supplierId ? state.suppliers.find(s => String(s.id) === String(p.supplierId)) : null) || null;
                supplierMap.set(key, {
                    key,
                    name: p.supplier || (supplierObj && supplierObj.name) || ('مورد ' + key),
                    supplierId: p.supplierId || null,
                    count: 0,
                    totalPurchases: 0,
                    paid: 0,
                    remaining: 0,
                    debt: supplierObj ? Number(supplierObj.debt || 0) : 0
                });
            }
            const agg = supplierMap.get(key);
            agg.count += 1;
            const capital = Number(p.totalCapitalCost) || 0;
            agg.totalPurchases += capital;
            if (p.paymentMethod === 'cash') agg.paid += capital;
            else if (p.paymentMethod === 'deferred') agg.remaining += capital;
        }

        const list = Array.from(supplierMap.values());
        if (countEl) countEl.textContent = list.length + ' مورد';

        if (list.length === 0) {
            root.innerHTML = emptyNode('لا يوجد موردين تعاملوا مع هذا المستودع حتى الآن.', '🤝');
            return;
        }

        const rows = list.map(s => {
            const totalPaid = s.paid;
            const remaining = s.debt > 0 ? s.debt : s.remaining;
            return `
                <tr>
                    <td>${s.name}</td>
                    <td>${s.count}</td>
                    <td class="badge-amount neg">${nf(s.totalPurchases)} ${CURRENCY}</td>
                    <td class="badge-amount pos">${nf(totalPaid)} ${CURRENCY}</td>
                    <td class="badge-amount neu">${nf(remaining)} ${CURRENCY}</td>
                </tr>
            `;
        }).join('');

        root.innerHTML = `
            <div class="table-wrapper">
                <table class="admin-table">
                    <thead>
                        <tr>
                            <th>اسم المورد</th>
                            <th>عدد عمليات الشراء</th>
                            <th>إجمالي المشتريات</th>
                            <th>المدفوع</th>
                            <th>المتبقي</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
    }

    // ============ Section 6: Analysis ============
    function computeCostOfGoodsSold(invoices) {
        let cogs = 0;
        for (const inv of invoices) {
            const profit = Number(inv.profit) || 0;
            const total = Number(inv.total) || 0;
            if (profit && total) {
                cogs += Math.max(0, total - profit);
                continue;
            }
            const items = Array.isArray(inv.items) && inv.items.length ? inv.items :
                (inv.productId ? [{ productId: inv.productId, quantity: inv.quantity || 0, retailPrice: inv.retailPrice || 0 }] : []);
            for (const it of items) {
                let cap = Number(it.capitalPrice) || 0;
                if (!cap) {
                    const invLine = state.inventory.find(x => String(x.productId) === String(it.productId));
                    if (invLine) cap = Number(invLine.capitalPrice) || 0;
                }
                const qty = Number(it.quantity) || 0;
                cogs += cap * qty;
            }
        }
        return cogs;
    }

    function computeExpenses() {
        const manual = (state.cashFundTx || []).filter(t =>
            t &&
            t.transactionType === 'payment' &&
            (t.source !== 'purchase-invoice') &&
            (t.linkedPurchaseInvoiceId == null || t.linkedPurchaseInvoiceId === '')
        );
        return manual.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    }

    function calculateWarehouseAnalysis() {
        const rows = state.warehouses.map(w => {
            const wid = w.id;
            const sales = state.salesInvoices.filter(s => belongsToWarehouse(s, wid));
            const purchases = state.purchases.filter(p => belongsToWarehouse(p, wid));
            const totalSales = sales.reduce((s, x) => s + (Number(x.total) || 0), 0);
            const totalPurchases = purchases.reduce((s, x) => s + (Number(x.totalCapitalCost) || 0), 0);
            const cogs = computeCostOfGoodsSold(sales);
            const grossProfit = Math.max(0, totalSales - cogs);

            const systemSales = state.salesInvoices.reduce((s, x) => s + (Number(x.total) || 0), 0);
            const expensesAll = computeExpenses();
            const share = (systemSales > 0 && totalSales > 0) ? (totalSales / systemSales) : 0;
            const expenseShare = expensesAll * share;

            const netProfit = grossProfit - expenseShare;
            const margin = (totalSales > 0) ? ((grossProfit / totalSales) * 100) : 0;

            return {
                warehouse: w,
                warehouseName: w.name,
                totalSales,
                totalPurchases,
                grossProfit,
                netProfit,
                margin
            };
        });
        return rows;
    }

    function renderOverallAnalysis() {
        const root = document.getElementById('overall-analysis');
        if (!root) return;

        const breakdown = calculateWarehouseAnalysis();
        const totalSales = breakdown.reduce((s, x) => s + x.totalSales, 0);
        const totalPurchases = breakdown.reduce((s, x) => s + x.totalPurchases, 0);
        const grossProfit = breakdown.reduce((s, x) => s + x.grossProfit, 0);
        const expensesAll = computeExpenses();
        const netProfit = grossProfit - expensesAll;
        const margin = (totalSales > 0) ? ((grossProfit / totalSales) * 100) : 0;

        root.innerHTML = `
            <div class="kpi-card c-success">
                <div class="kpi-label">إجمالي قيمة المبيعات</div>
                <div class="kpi-value">${nf(totalSales)} ${CURRENCY}</div>
                <div class="kpi-sub">كل المستودعات — مبيعات مكتملة</div>
            </div>
            <div class="kpi-card c-warning">
                <div class="kpi-label">إجمالي قيمة المشتريات</div>
                <div class="kpi-value">${nf(totalPurchases)} ${CURRENCY}</div>
                <div class="kpi-sub">رأس مال البضاعة الداخل</div>
            </div>
            <div class="kpi-card c-purple">
                <div class="kpi-label">إجمالي الأرباح (الإجمالي)</div>
                <div class="kpi-value">${nf(grossProfit)} ${CURRENCY}</div>
                <div class="kpi-sub">المبيعات - تكلفة البضاعة المباعة</div>
            </div>
            <div class="kpi-card c-teal">
                <div class="kpi-label">صافي الأرباح</div>
                <div class="kpi-value">${nf(netProfit)} ${CURRENCY}</div>
                <div class="kpi-sub">بعد خصم المصروفات الفعلية فقط (${nf(expensesAll)})</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-label">هامش الربح</div>
                <div class="kpi-value">${nf(margin)}%</div>
                <div class="kpi-sub">نسبة الربح الإجمالي من المبيعات</div>
            </div>
        `;
    }

    function renderWarehouseAnalysisTable() {
        const tbody = document.querySelector('#warehouse-analysis-table tbody');
        if (!tbody) return;
        const breakdown = calculateWarehouseAnalysis();
        if (breakdown.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="padding:16px;text-align:center;color:#94a3b8;">لا توجد مستودعات متاحة حالياً.</td></tr>`;
            return;
        }
        tbody.innerHTML = breakdown.map(b => `
            <tr>
                <td><strong>${b.warehouseName || ('مستودع ' + (b.warehouse && b.warehouse.id))}</strong></td>
                <td class="badge-amount pos">${nf(b.totalSales)} ${CURRENCY}</td>
                <td class="badge-amount neg">${nf(b.totalPurchases)} ${CURRENCY}</td>
                <td class="badge-amount pos">${nf(b.grossProfit)} ${CURRENCY}</td>
                <td class="badge-amount ${b.netProfit >= 0 ? 'pos' : 'neg'}">${nf(b.netProfit)} ${CURRENCY}</td>
                <td>
                    <span class="status-pill ${b.margin >= 20 ? 'ok' : (b.margin >= 5 ? 'warn' : 'danger')}">
                        ${nf(b.margin)}%
                    </span>
                </td>
            </tr>
        `).join('');
    }

    // ============ Sidebar nav ============
    function bindSidebarNav() {
        const links = document.querySelectorAll('.nav-link');
        links.forEach(btn => {
            btn.addEventListener('click', () => {
                links.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const targetId = btn.getAttribute('data-target');
                const el = document.getElementById(targetId);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }

    // ============ Render entrypoint ============
    function renderAdminDashboard() {
        loadAllData();
        updateWarehouseCounts();
        renderWarehousesTable();
        loadWarehouses();
        renderWarehouseInfo();
        renderPurchaseRecords();
        renderInventory();
        renderSales();
        renderSuppliers();
        renderOverallAnalysis();
        renderWarehouseAnalysisTable();
    }

    // ============ Storage sync (live refresh across tabs) ============
    function bindStorageEvents() {
        window.addEventListener('storage', (e) => {
            renderAdminDashboard();
        });
    }

    function bindButtons() {
        const logoutBtn = document.getElementById('logout-btn');
        const logoutTop = document.getElementById('logout-btn-top');
        const refreshBtn = document.getElementById('refresh-btn');
        if (logoutBtn) logoutBtn.addEventListener('click', doLogout);
        if (logoutTop) logoutTop.addEventListener('click', doLogout);
        if (refreshBtn) refreshBtn.addEventListener('click', renderAdminDashboard);

        const select = document.getElementById('warehouse-select');
        if (select) select.addEventListener('change', handleWarehouseFilter);

        const form = document.getElementById('warehouse-form');
        if (form) form.addEventListener('submit', onWarehouseFormSubmit);

        const resetBtn = document.getElementById('warehouse-reset-btn');
        if (resetBtn) resetBtn.addEventListener('click', onWarehouseResetClick);

        // Expose edit/delete handlers globally for inline onclick in rendered table rows
        window.__adminEditWarehouse = function (id) { onEditWarehouseClick(id); };
        window.__adminDeleteWarehouse = function (id) { onDeleteWarehouseClick(id); };
    }

    // ============ Boot ============
    document.addEventListener('DOMContentLoaded', function () {
        if (!enforceAdmin()) return;
        bindSidebarNav();
        bindButtons();
        bindStorageEvents();
        renderAdminDashboard();
    });
})();

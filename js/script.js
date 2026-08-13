        // ==============================================
        // ABSOLUTE SYSTEM-WIDE CURRENCY LOCK (SYP ONLY)
        // Do not allow user override anywhere — single-source-of-truth constant.
        // ==============================================
        const SYSTEM_CURRENCY_CODE = 'SYP';
        const SYSTEM_CURRENCY_SYMBOL = 'ل.س';
        const SYSTEM_CURRENCY_DISPLAY = `${SYSTEM_CURRENCY_SYMBOL} (${SYSTEM_CURRENCY_CODE})`;

        // ===== MINIMAL WAREHOUSE CONTEXT INJECTION =====
        // Preserves every existing UI/layout/behavior exactly.
        // New records will receive warehouseId from the authenticated warehouse session.
        // The Admin Dashboard is the ONLY source of truth for the warehouses list;
        // NO defaults are seeded here — the admin creates all warehouses.
        function getCurrentWarehouseContext() {
            let session = null;
            try { session = JSON.parse(sessionStorage.getItem('wms_auth_session')); } catch (e) { session = null; }
            if (session && session.role === 'warehouse' && session.warehouseId) {
                return {
                    warehouseId: session.warehouseId,
                    warehouseName: session.warehouseName || null,
                    warehouseManager: session.warehouseManager || null
                };
            }
            return { warehouseId: null, warehouseName: null, warehouseManager: null };
        }
        const WAREHOUSE_CONTEXT = getCurrentWarehouseContext();
        const CWID = WAREHOUSE_CONTEXT.warehouseId;
        const CURRENT_WH_NAME = WAREHOUSE_CONTEXT.warehouseName;
        const CURRENT_WH_MANAGER = WAREHOUSE_CONTEXT.warehouseManager;

        function enforceWarehouseAuth() {
            let session = null;
            try { session = JSON.parse(sessionStorage.getItem('wms_auth_session')); } catch (e) { session = null; }
            if (!session || session.authenticated !== true || session.role !== 'warehouse' || !session.warehouseId) {
                try {
                    sessionStorage.removeItem('wms_auth_session');
                } catch (e) { /* ignore */ }
                window.location.replace('login.html');
                throw new Error('Warehouse authentication required — redirecting to login.');
            }
        }

        function doWarehouseLogout() {
            try {
                sessionStorage.removeItem('wms_auth_session');
            } catch (e) { /* ignore */ }
            window.location.replace('login.html');
        }

        function renderWelcomeHeader() {
            const headerEl = document.getElementById('wh-welcome-header');
            const managerEl = document.getElementById('welcome-manager-line');
            const warehouseEl = document.getElementById('welcome-warehouse-line');
            if (!headerEl || !managerEl || !warehouseEl) return;
            const managerDisplay = CURRENT_WH_MANAGER && String(CURRENT_WH_MANAGER).trim() !== ''
                ? String(CURRENT_WH_MANAGER)
                : '';
            managerEl.textContent = managerDisplay !== ''
                ? 'مرحباً - ' + managerDisplay
                : 'مرحباً';
            const whDisplay = CURRENT_WH_NAME && String(CURRENT_WH_NAME).trim() !== ''
                ? String(CURRENT_WH_NAME)
                : '';
            warehouseEl.textContent = whDisplay;
        }

        function safeParse(raw, fallback) {
            try {
                const v = JSON.parse(raw);
                if (v == null) return fallback;
                return v;
            } catch (e) {
                return fallback;
            }
        }

        function loadScopedCashBalance() {
            if (CWID == null) return 0;
            const all = safeParse(localStorage.getItem('cash_balances'), {});
            const val = parseFloat(all[String(CWID)]);
            if (isNaN(val) || val == null) return 0;
            return val;
        }
        function saveScopedCashBalance(val) {
            if (CWID == null) return;
            const all = safeParse(localStorage.getItem('cash_balances'), {});
            all[String(CWID)] = Number(val) || 0;
            try { localStorage.setItem('cash_balances', JSON.stringify(all)); } catch (e) { /* ignore */ }
        }
        function persistCashBalance() {
            saveScopedCashBalance(cashBalance);
        }

        function matchesWarehouse(record, warehouseId) {
            if (warehouseId == null || warehouseId === '') return false;
            const rid = (record && record.warehouseId !== undefined && record.warehouseId !== null)
                ? record.warehouseId : null;
            return String(rid) === String(warehouseId);
        }

        function canAccessRecord(record) {
            return matchesWarehouse(record, CWID);
        }

        function getScopedMaterials() {
            if (CWID == null) return [];
            return materials.filter(m => matchesWarehouse(m, CWID));
        }
        function getScopedInventory() {
            if (CWID == null) return [];
            return inventory.filter(i => matchesWarehouse(i, CWID));
        }
        function getScopedPurchases() {
            if (CWID == null) return [];
            return purchaseInvoices.filter(p => matchesWarehouse(p, CWID));
        }
        function getScopedSalesInvoices() {
            if (CWID == null) return [];
            return salesInvoices.filter(s => matchesWarehouse(s, CWID));
        }
        function getScopedSalesLeads() {
            if (CWID == null) return [];
            return salesLeads.filter(l => matchesWarehouse(l, CWID));
        }
        function getScopedLedger() {
            if (CWID == null) return [];
            return materialMovementLedger.filter(e => matchesWarehouse(e, CWID));
        }
        function getScopedCashTx() {
            if (CWID == null) return [];
            return cashFundTransactions.filter(t => matchesWarehouse(t, CWID));
        }

        function findInventoryItem(productId) {
            return inventory.find(i => String(i.productId) === String(productId) && matchesWarehouse(i, CWID));
        }

        let materials = JSON.parse(localStorage.getItem('materials')) || [];
        let inventory = JSON.parse(localStorage.getItem('inventory')) || [];
        let suppliers = JSON.parse(localStorage.getItem('crm_suppliers')) || [];
        let purchaseInvoices = JSON.parse(localStorage.getItem('crm_purchases')) || [];
        let salesLeads = JSON.parse(localStorage.getItem('sales_leads')) || [];
        let salesInvoices = JSON.parse(localStorage.getItem('sales_invoices')) || [];
        let materialMovementLedger = JSON.parse(localStorage.getItem('material_movement_ledger')) || [];
        let cashFundTransactions = JSON.parse(localStorage.getItem('cash_fund_transactions')) || [];
        let cashBalance = loadScopedCashBalance();
        let currentExtractedData = null;

        function switchView(viewName) {
            document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
            document.querySelectorAll('.sidebar-item').forEach(s => s.classList.remove('active'));
            document.getElementById('view-' + viewName).classList.remove('hidden');
            document.querySelector('[data-view="' + viewName + '"]').classList.add('active');

            if (viewName === 'materials') {
                renderMaterials();
                renderMaterialLedgerFilters();
                renderMaterialLedger();
            }
            if (viewName === 'purchase') {
                renderPurchaseSuppliers();
                renderPurchases();
                resetPurchaseForm();
                addPurchaseRow(); 
            }
            if (viewName === 'inventory') renderInventory();
            if (viewName === 'suppliers') renderSuppliers();
            if (viewName === 'sales-pipeline') {
                renderPipeline();
                renderSalesInvoices();
            }
            if (viewName === 'analytics') {
                renderAnalytics();
                populateCashFundSuppliers();
                renderCashFundHistory();
            }
        }

        function showToast(message, kind) {
            const toast = document.getElementById('toast');
            const toastMsg = document.getElementById('toast-message');
            const toastIcon = document.getElementById('toast-icon');
            toastMsg.textContent = message;
            
            toast.classList.remove('hidden', 'bg-red-600', 'bg-green-600', 'bg-blue-600',
                'border-red-400', 'border-green-400', 'border-blue-400',
                'text-white');
            
            if (kind === 'success') {
                toast.classList.add('bg-green-600', 'border-green-400', 'text-white');
                toastIcon.textContent = '✅';
            } else if (kind === 'error') {
                toast.classList.add('bg-red-600', 'border-red-400', 'text-white');
                toastIcon.textContent = '⛔';
            } else {
                toast.classList.add('bg-blue-600', 'border-blue-400', 'text-white');
                toastIcon.textContent = 'ℹ️';
            }
            
            void toast.offsetWidth;
            
            toast.classList.remove('opacity-0', 'translate-y-[-30px]', 'scale-95');
            toast.classList.add('opacity-100', 'translate-y-0', 'scale-100');
            
            setTimeout(() => {
                toast.classList.remove('opacity-100', 'translate-y-0', 'scale-100');
                toast.classList.add('opacity-0', 'translate-y-[-30px]', 'scale-95');
            
                setTimeout(() => toast.classList.add('hidden'), 700);
            }, 3000);
        }

        
        document.getElementById('material-form').addEventListener('submit', function (e) {
            e.preventDefault();
            const id = document.getElementById('material-id').value;
            const existing = id ? materials.find(m => m.id === id) : null;
            const material = {
                id: id || Date.now().toString(),
                code: document.getElementById('material-code').value,
                name: document.getElementById('material-name').value,
                category: document.getElementById('material-category').value,
                currency: SYSTEM_CURRENCY_CODE,
                image: document.getElementById('material-image').value,
                warehouseId: (existing && existing.warehouseId) ? existing.warehouseId : (CWID != null ? CWID : null)
            };

            if (id) {
                const index = materials.findIndex(m => m.id === id);
                if (index !== -1) materials[index] = material;
            } else {
                materials.push(material);
            }

            localStorage.setItem('materials', JSON.stringify(materials));
            this.reset();
            document.getElementById('material-id').value = '';
            renderMaterials();
        });

        function renderMaterials() {
            const list = document.getElementById('materials-list');
            const scoped = getScopedMaterials();
            list.innerHTML = scoped.map(m => `
                <div class="bg-slate-700 p-4 rounded-lg flex items-center gap-4">
                    ${m.image ? `<img src="${m.image}" class="w-16 h-16 rounded-lg object-cover">` : '<div class="w-16 h-16 rounded-lg bg-slate-600 flex items-center justify-center text-2xl">📦</div>'}
                    <div class="flex-1">
                        <p class="font-semibold">${m.name}</p>
                        <p class="text-sm text-slate-400">${m.code} • ${m.category}</p>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="viewMaterialDetails('${m.id}')" class="px-3 py-1 bg-purple-600 rounded-lg text-sm">تفاصيل وإحصائيات</button>
                        <button onclick="editMaterial('${m.id}')" class="px-3 py-1 bg-blue-600 rounded-lg text-sm">Edit / تعديل</button>
                        <button onclick="deleteMaterial('${m.id}')" class="px-3 py-1 bg-red-600 rounded-lg text-sm">Delete / حذف</button>
                    </div>
                </div>
            `).join('');
        }

        function editMaterial(id) {
            const scoped = getScopedMaterials();
            const material = scoped.find(m => m.id === id);
            if (!material) return;
            document.getElementById('material-id').value = material.id;
            document.getElementById('material-code').value = material.code;
            document.getElementById('material-name').value = material.name;
            document.getElementById('material-category').value = material.category;
            document.getElementById('material-image').value = material.image || '';
        }

        function deleteMaterial(id) {
            const existing = materials.find(m => m.id === id);
            if (!existing || !canAccessRecord(existing)) return;
            if (confirm('Are you sure? / هل أنت متأكد من الحذف؟')) {
                materials = materials.filter(m => !(m.id === id && canAccessRecord(m)));
                localStorage.setItem('materials', JSON.stringify(materials));
                renderMaterials();
            }
        }

        
        function renderMaterialLedgerFilters() {
            const supplierSelect = document.getElementById('ledger-filter-supplier');
            const productSelect = document.getElementById('ledger-filter-product');

            const scopedPurchases = getScopedPurchases();
            const seenSupplierIds = new Set();
            const scopedSuppliers = [];
            scopedPurchases.forEach(p => {
                if (p.supplierId && !seenSupplierIds.has(String(p.supplierId))) {
                    seenSupplierIds.add(String(p.supplierId));
                    const s = suppliers.find(x => String(x.id) === String(p.supplierId));
                    if (s) scopedSuppliers.push(s);
                }
            });

            supplierSelect.innerHTML = '<option value="">All Suppliers / جميع الموردون</option>' +
                scopedSuppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('');

            const scopedMaterials = getScopedMaterials();
            productSelect.innerHTML = '<option value="">All Products / جميع المواد</option>' +
                scopedMaterials.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
        }

        function applyLedgerFilters() {
            renderMaterialLedger();
        }

        function renderMaterialLedger() {
            const tbody = document.getElementById('material-ledger-table');
            const tfoot = document.getElementById('material-ledger-footer');
            if (!tbody || !tfoot) return;

        
            const filterSupplierId = document.getElementById('ledger-filter-supplier').value;
            const filterDate = document.getElementById('ledger-filter-date').value;
            const filterProductId = document.getElementById('ledger-filter-product').value;

        
            let filteredLedger = [...getScopedLedger()];

            if (filterSupplierId) {
                filteredLedger = filteredLedger.filter(entry => entry.supplierId === filterSupplierId);
            }

            if (filterDate) {
                filteredLedger = filteredLedger.filter(entry => {
                    const entryDate = new Date(entry.date).toISOString().split('T')[0];
                    return entryDate === filterDate;
                });
            }

            if (filterProductId) {
                filteredLedger = filteredLedger.filter(entry => entry.productId === filterProductId);
            }

        
            const totalCost = filteredLedger.reduce((sum, entry) => {
                const cost = parseFloat(entry.totalCost) || 0;
                return sum + cost;
            }, 0);

        
            if (filteredLedger.length === 0) {
                tbody.innerHTML = `<tr class="border-t border-slate-700"><td colspan="8" class="px-4 py-4 text-center text-slate-400">No entries / لا توجد حركات</td></tr>`;
            } else {
                tbody.innerHTML = filteredLedger.map(entry => {
                    const qtyClass = (entry.quantity < 0) ? 'text-red-400' : 'text-green-400';
                    const totalClass = (parseFloat(entry.totalCost || 0) < 0) ? 'text-red-400' : 'text-green-400';
                    const typeLabel = entry.typeLabel || entry.type;
                    return `
                    <tr class="border-t border-slate-700">
                        <td class="px-4 py-2 font-semibold">${typeLabel}</td>
                        <td class="px-4 py-2">${entry.invoiceNum || 'N/A'}</td>
                        <td class="px-4 py-2">${entry.supplier || entry.customer || 'N/A'}</td>
                        <td class="px-4 py-2">${entry.productName || 'N/A'}</td>
                        <td class="px-4 py-2">${new Date(entry.date).toLocaleDateString('ar-SA')}</td>
                        <td class="px-4 py-2 ${qtyClass}">${entry.quantity}</td>
                        <td class="px-4 py-2">${entry.unitPrice || 0}</td>
                        <td class="px-4 py-2 ${totalClass}">${entry.totalCost || 0}</td>
                    </tr>
                `}).join('');
            }

        
            const totalPurchases = filteredLedger.reduce((sum, entry) => {
                if (entry.transactionCategory === 'purchase' && entry.quantity > 0) {
                    return sum + (parseFloat(entry.totalCost) || 0);
                }
                return sum;
            }, 0);
            const totalSales = filteredLedger.reduce((sum, entry) => {
                if (entry.transactionCategory === 'sale' && entry.quantity < 0) {
                    return sum + Math.abs(parseFloat(entry.totalCost) || 0);
                }
                return sum;
            }, 0);
            const totalReturns = filteredLedger.reduce((sum, entry) => {
                if (entry.transactionCategory === 'return') {
                    return sum + Math.abs(parseFloat(entry.totalCost) || 0);
                }
                return sum;
            }, 0);

            tfoot.innerHTML = `
                <tr>
                    <td colspan="3" class="px-4 py-3 text-right text-slate-300 font-semibold">
                        إجمالي المشتريات الظاهرة:
                    </td>
                    <td class="px-4 py-3 text-left text-green-400 font-bold">
                        ${totalPurchases.toFixed(2)}
                    </td>
                    <td colspan="2" class="px-4 py-3 text-right text-slate-300 font-semibold">
                        إجمالي المبيعات الظاهرة:
                    </td>
                    <td colspan="2" class="px-4 py-3 text-left text-blue-400 font-bold">
                        ${totalSales.toFixed(2)}
                    </td>
                </tr>
                <tr class="border-t border-slate-600">
                    <td colspan="5" class="px-4 py-3 text-right text-slate-300 font-semibold">
                        إجمالي المرتجعات الظاهرة:
                    </td>
                    <td colspan="3" class="px-4 py-3 text-left text-orange-400 font-bold">
                        ${totalReturns.toFixed(2)}
                    </td>
                </tr>
            `;
        }

        
        function viewMaterialDetails(id) {
            openMaterialDiagnosticModal(id);
        }

        function openMaterialDiagnosticModal(productId) {
            const scopedMaterials = getScopedMaterials();
            const material = scopedMaterials.find(m => m.id === productId);
            if (!material) return;

        
            const invItem = findInventoryItem(productId);
            const currentStock = invItem ? invItem.quantity : 0;

            const scopedLedger = getScopedLedger();
            const materialPurchases = scopedLedger.filter(
                e => e.productId === productId && (e.type === 'شراء' || e.transactionCategory === 'purchase')
            );
            const totalPurchasedQty = materialPurchases.reduce((sum, e) => sum + Math.max(0, (e.quantity || 0)), 0);
            const totalPurchasedCost = materialPurchases.reduce((sum, e) => sum + Math.max(0, (e.totalCost || 0)), 0);

        
            let totalSoldQty = 0;
            let totalSalesRevenue = 0;
            const scopedSales = getScopedSalesInvoices();
            scopedSales.forEach(inv => {
                if (inv.items) {
                    inv.items.forEach(item => {
                        if (item.productId === productId) {
                            totalSoldQty += item.quantity;
                            totalSalesRevenue += item.retailPrice * item.quantity;
                        }
                    });
                } else if (inv.productId === productId) {
                    totalSoldQty += inv.quantity;
                    totalSalesRevenue += inv.total;
                }
            });

        
            let forecastQty = 0;
            if (totalSoldQty > 0) {
                let earliestDate = new Date();
                let latestDate = new Date();
                scopedSales.forEach(inv => {
                    const invDate = new Date(inv.date);
                    if ((inv.items && inv.items.some(i => i.productId === productId)) || inv.productId === productId) {
                        if (invDate < earliestDate) earliestDate = invDate;
                        if (invDate > latestDate) latestDate = invDate;
                    }
                });

                const months = Math.max(1, Math.ceil((latestDate - earliestDate) / (1000 * 60 * 60 * 24 * 30)));
                const avgMonthlySales = totalSoldQty / months;

                
                forecastQty = Math.ceil(avgMonthlySales * 1.5 - currentStock);
                if (forecastQty < 0) forecastQty = 0;
            } else {
                forecastQty = 10;
            }

            
            const contentDiv = document.getElementById('material-details-content');
            contentDiv.innerHTML = `
                <div class="grid grid-cols-2 gap-4 mb-6">
                    <div class="bg-slate-700 p-4 rounded-lg">
                        <p class="text-slate-400 text-sm mb-1">اسم المادة / Product Name</p>
                        <p class="text-lg font-semibold">${material.name}</p>
                    </div>
                    <div class="bg-slate-700 p-4 rounded-lg">
                        <p class="text-slate-400 text-sm mb-1">كود المادة / Product Code</p>
                        <p class="text-lg font-semibold">${material.code}</p>
                    </div>
                    <div class="bg-slate-700 p-4 rounded-lg">
                        <p class="text-slate-400 text-sm mb-1">الكمية المتوفرة / Current Stock</p>
                        <p class="text-lg font-semibold ${currentStock < 3 ? 'text-red-400' : 'text-green-400'}">${currentStock}</p>
                    </div>
                    <div class="bg-slate-700 p-4 rounded-lg">
                        <p class="text-slate-400 text-sm mb-1">الفئة / Category</p>
                        <p class="text-lg font-semibold">${material.category}</p>
                    </div>
                </div>

                <div class="border-t border-slate-700 pt-4 mb-6">
                    <h4 class="text-xl font-semibold mb-4 text-blue-400">الإحصائيات / Statistics</h4>
                    <div class="grid grid-cols-2 gap-4">
                        <div class="bg-slate-700 p-4 rounded-lg">
                            <p class="text-slate-400 text-sm mb-1">إجمالي كمية الشراء / Total Purchased Qty</p>
                            <p class="text-lg font-semibold">${totalPurchasedQty}</p>
                        </div>
                        <div class="bg-slate-700 p-4 rounded-lg">
                            <p class="text-slate-400 text-sm mb-1">إجمالي تكلفة الشراء / Total Purchased Cost</p>
                            <p class="text-lg font-semibold">${totalPurchasedCost.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</p>
                        </div>
                        <div class="bg-slate-700 p-4 rounded-lg">
                            <p class="text-slate-400 text-sm mb-1">إجمالي كمية المبيعات / Total Sold Qty</p>
                            <p class="text-lg font-semibold">${totalSoldQty}</p>
                        </div>
                        <div class="bg-slate-700 p-4 rounded-lg">
                            <p class="text-slate-400 text-sm mb-1">إجمالي إيرادات المبيعات / Total Sales Revenue</p>
                            <p class="text-lg font-semibold">${totalSalesRevenue.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</p>
                        </div>
                    </div>
                </div>

                <div class="border-t border-slate-700 pt-4">
                    <h4 class="text-xl font-semibold mb-4 text-purple-400">التوقعات الذكية للشهر القادم / AI Demand Forecast</h4>
                    <div class="bg-purple-900 bg-opacity-30 p-6 rounded-lg border border-purple-700">
                        <p class="text-center text-lg">
                            بناءً على حركة البيع والشراء، نوصي بشراء <span class="text-2xl font-bold text-purple-400">${forecastQty}</span> قطعة للشهر القادم لتفادي نفاد المخزون
                        </p>
                    </div>
                </div>
            `;

            // Show modal
            const modal = document.getElementById('material-details-modal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeMaterialDetailsModal() {
            const modal = document.getElementById('material-details-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        
        function openItemizedDetailsGeneric({ title, summaryCards, items, currency }) {
            const modal = document.getElementById('itemized-details-modal');
            const titleEl = document.getElementById('itemized-modal-title');
            const summaryEl = document.getElementById('itemized-modal-summary');
            const tbodyEl = document.getElementById('itemized-modal-tablebody');
            const tfootEl = document.getElementById('itemized-modal-tablefoot');

            titleEl.textContent = title || 'تفاصيل الفاتورة';

        
            summaryEl.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    ${summaryCards.map(sc => `
                        <div class="bg-slate-700 bg-opacity-60 p-3 rounded-lg border border-slate-600">
                            <p class="text-xs text-slate-400 mb-1">${sc.label}</p>
                            <p class="text-lg font-semibold ${sc.colorClass || 'text-slate-100'}">${sc.value}</p>
                        </div>
                    `).join('')}
                </div>
            `;

        
            let grandTotal = 0;
            let grandQty = 0;
            tbodyEl.innerHTML = items.map((item, idx) => {
                const unitPrice = parseFloat(item.unitPrice) || 0;
                const qty = parseFloat(item.quantity) || 0;
                const subtotal = unitPrice * qty;
                grandTotal += subtotal;
                grandQty += qty;
                return `
                    <tr class="border-t border-slate-700 hover:bg-slate-700 hover:bg-opacity-30 transition-all">
                        <td class="px-4 py-3 text-slate-500">${idx + 1}</td>
                        <td class="px-4 py-3 font-medium">${item.productName || 'N/A'}</td>
                        <td class="px-4 py-3 text-center">${qty}</td>
                        <td class="px-4 py-3">${unitPrice.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</td>
                        <td class="px-4 py-3 font-bold text-blue-400">${subtotal.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</td>
                    </tr>
                `;
            }).join('');

            if (items.length === 0) {
                tbodyEl.innerHTML = `<tr class="border-t border-slate-700"><td colspan="5" class="px-4 py-6 text-center text-slate-400">لا توجد عناصر في هذه الفاتورة</td></tr>`;
            }

        
            tfootEl.innerHTML = `
                <tr>
                    <td colspan="3" class="px-4 py-3 text-right text-lg font-semibold text-slate-300">إجمالي الكمية</td>
                    <td colspan="2" class="px-4 py-3 text-left text-xl font-bold text-purple-400">${grandQty}</td>
                </tr>
                <tr class="border-t border-slate-600">
                    <td colspan="3" class="px-4 py-3 text-right text-xl font-bold text-slate-200">إجمالي قيمة الفاتورة</td>
                    <td colspan="2" class="px-4 py-3 text-left text-2xl font-bold text-green-400">${grandTotal.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</td>
                </tr>
            `;

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeItemizedDetailsModal() {
            const modal = document.getElementById('itemized-details-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        function openItemizedSalesDetails(invoiceId) {
            const inv = salesInvoices.find(s => s.id === invoiceId);
            if (!inv) {
                showToast('Sales invoice not found! / لم يتم العثور على فاتورة المبيعات!');
                return;
            }

        
            const items = inv.items ? inv.items.map(i => ({
                productName: i.productName,
                quantity: i.quantity,
                unitPrice: i.retailPrice
            })) : [{
                productName: inv.productName,
                quantity: inv.quantity,
                unitPrice: inv.retailPrice
            }];

            const summaryCards = [
                { label: 'Invoice Number / رقم الفاتورة', value: inv.invoiceNumber, colorClass: 'text-blue-400' },
                { label: 'Customer / العميل', value: inv.customerName || 'N/A', colorClass: 'text-slate-100' },
                { label: 'Date / التاريخ', value: new Date(inv.date).toLocaleDateString('ar-SA'), colorClass: 'text-slate-100' },
                { label: 'Payment Method / طريقة الدفع', value: inv.paymentMethod || 'N/A', colorClass: 'text-purple-400' }
            ];

            openItemizedDetailsGeneric({
                title: `تفاصيل فاتورة المبيعات - ${inv.invoiceNumber}`,
                summaryCards,
                items,
                currency: inv.currency
            });
        }

        function openItemizedPurchaseDetails(invoiceId) {
            const inv = purchaseInvoices.find(p => p.id === invoiceId);
            if (!inv) {
                showToast('Purchase invoice not found! / لم يتم العثور على فاتورة الشراء!');
                return;
            }

        
            const items = inv.items ? inv.items.map(i => ({
                productName: i.productName,
                quantity: i.quantity,
                unitPrice: i.capitalPrice
            })) : [{
                productName: inv.productName,
                quantity: inv.quantity,
                unitPrice: inv.capitalPrice
            }];

            const paymentText = inv.paymentMethod === 'cash' ? 'نقداً (Cash)' : 'آجل (Deferred)';
            const summaryCards = [
                { label: 'Invoice Number / رقم الفاتورة', value: inv.invoiceNum, colorClass: 'text-blue-400' },
                { label: 'Supplier / المورد', value: inv.supplier || 'N/A', colorClass: 'text-slate-100' },
                { label: 'Date / التاريخ', value: new Date(inv.date).toLocaleDateString('ar-SA'), colorClass: 'text-slate-100' },
                { label: 'Payment Method / طريقة الدفع', value: paymentText, colorClass: 'text-purple-400' }
            ];

            const currency = (inv.items && inv.items[0]) ? inv.items[0].currency :
                inventory.find(i => i.productId === inv.productId)?.currency ||
                materials.find(m => (inv.items && inv.items[0] && m.id === inv.items[0].productId) || m.id === inv.productId)?.currency || '';

            openItemizedDetailsGeneric({
                title: `تفاصيل فاتورة الشراء - ${inv.invoiceNum}`,
                summaryCards,
                items,
                currency
            });
        }

        
        document.getElementById('supplier-form').addEventListener('submit', function (e) {
            e.preventDefault();
            const id = document.getElementById('supplier-id').value;
            const existing = id ? suppliers.find(s => s.id === id) : null;
            const supplier = {
                id: id || Date.now().toString(),
                name: document.getElementById('supplier-name').value,
                phone: document.getElementById('supplier-phone').value,
                city: document.getElementById('supplier-city').value,
                warehouseId: (existing && existing.warehouseId) ? existing.warehouseId : (CWID != null ? CWID : null),
                debt: (existing && existing.debt != null) ? existing.debt : 0
            };

            if (id) {
                const index = suppliers.findIndex(s => s.id === id);
                if (index !== -1) suppliers[index] = supplier;
            } else {
                suppliers.push(supplier);
            }

            localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));
            this.reset();
            document.getElementById('supplier-id').value = '';
            renderSuppliers();
        });

        function renderSuppliers() {
            const list = document.getElementById('suppliers-list');
            const scoped = getScopedSuppliers();
            list.innerHTML = scoped.map(s => `
                <div class="bg-slate-700 p-4 rounded-lg flex items-center gap-4">
                    <div class="flex-1">
                        <p class="font-semibold">${s.name}</p>
                        <p class="text-sm text-slate-400">${s.phone ? s.phone : 'No phone'} • ${s.city ? s.city : 'No city'}</p>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="viewSupplierDetails('${s.id}')" class="px-3 py-1 bg-purple-600 rounded-lg text-sm">View / عرض</button>
                        <button onclick="editSupplier('${s.id}')" class="px-3 py-1 bg-blue-600 rounded-lg text-sm">Edit / تعديل</button>
                        <button onclick="deleteSupplier('${s.id}')" class="px-3 py-1 bg-red-600 rounded-lg text-sm">Delete / حذف</button>
                    </div>
                </div>
            `).join('');
        }

        function editSupplier(id) {
            const scoped = getScopedSuppliers();
            const supplier = scoped.find(s => s.id === id);
            if (!supplier) return;
            document.getElementById('supplier-id').value = supplier.id;
            document.getElementById('supplier-name').value = supplier.name;
            document.getElementById('supplier-phone').value = supplier.phone || '';
            document.getElementById('supplier-city').value = supplier.city || '';
        }

        function deleteSupplier(id) {
            if (confirm('Are you sure? / هل أنت متأكد من الحذف؟')) {
                suppliers = suppliers.filter(s => s.id !== id);
                localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));
                renderSuppliers();
            }
        }

        function calcSupplierScopedDebt(supplierId) {
            const scopedPurchases = getScopedPurchases().filter(p => String(p.supplierId) === String(supplierId));
            const totalDeferred = scopedPurchases
                .filter(p => p.paymentMethod === 'deferred')
                .reduce((s, p) => s + (parseFloat(p.totalCapitalCost) || 0), 0);
            const scopedCashTx = getScopedCashTx().filter(t =>
                t.transactionType === 'payment' && String(t.supplierId) === String(supplierId)
            );
            const totalPaid = scopedCashTx.reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);
            return Math.max(0, totalDeferred - totalPaid);
        }

        function viewSupplierDetails(id) {
            const supplier = suppliers.find(s => s.id === id);
            if (!supplier) return;
            const supplierPurchases = getScopedPurchases().filter(p => String(p.supplierId) === id || p.supplier === supplier.name);
            const detailsDiv = document.getElementById('supplier-details');
            const contentDiv = document.getElementById('supplier-details-content');

            let purchasesTableHtml = '';
            if (supplierPurchases.length > 0) {
        
                let invoiceRows = supplierPurchases.map(p => {
                    let itemsSummary = '';
                    let totalQty = 0;
                    if (p.items && p.items.length > 0) {
                        itemsSummary = p.items.map(i => `${i.productName} x${i.quantity}`).join(', ');
                        p.items.forEach(i => totalQty += (i.quantity || 0));
                    } else {
                        itemsSummary = `${p.productName} x${p.quantity}`;
                        totalQty = p.quantity || 0;
                    }
                    const paymentText = p.paymentMethod === 'cash' ? 'نقداً' : 'آجل';
                    return `
                        <tr class="border-t border-slate-700">
                            <td class="px-4 py-2 font-semibold text-blue-400">${p.invoiceNum}</td>
                            <td class="px-4 py-2">${new Date(p.date).toLocaleDateString('ar-SA')}</td>
                            <td class="px-4 py-2">${itemsSummary}</td>
                            <td class="px-4 py-2 text-center">${totalQty}</td>
                            <td class="px-4 py-2 font-semibold text-green-400">${(p.totalCapitalCost || 0).toFixed(2)}</td>
                            <td class="px-4 py-2">${paymentText}</td>
                            <td class="px-4 py-2">
                                <button onclick="openItemizedPurchaseDetails('${p.id}')" class="px-3 py-1 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm transition-all">تفاصيل المشتريات</button>
                            </td>
                        </tr>
                    `;
                }).join('');

                purchasesTableHtml = `
                    <h4 class="font-semibold mt-6 mb-3">Purchase History / سجل المراء</h4>
                    <div class="overflow-x-auto">
                        <table class="w-full text-sm">
                            <thead class="bg-slate-700">
                                <tr>
                                    <th class="px-4 py-2 text-right">Invoice / الفاتورة</th>
                                    <th class="px-4 py-2 text-right">Date / التاريخ</th>
                                    <th class="px-4 py-2 text-right">Items / العناصر</th>
                                    <th class="px-4 py-2 text-right">Total Qty / إجمالي الكمية</th>
                                    <th class="px-4 py-2 text-right">Total Cost / التكلفة الإجمالية</th>
                                    <th class="px-4 py-2 text-right">Payment / طريقة الدفع</th>
                                    <th class="px-4 py-2 text-right">Actions / الإجراءات</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${invoiceRows}
                            </tbody>
                        </table>
                    </div>
                `;
            }

            const scopedDebt = calcSupplierScopedDebt(id);
            contentDiv.innerHTML = `
                <div class="grid grid-cols-2 gap-4 mb-4">
                    <div class="bg-slate-700 p-3 rounded-lg">
                        <span class="text-slate-400">Supplier Name / اسم المورد:</span> ${supplier.name}
                    </div>
                    <div class="bg-slate-700 p-3 rounded-lg">
                        <span class="text-slate-400">Phone / رقم الهاتف:</span> ${supplier.phone || 'Not provided'}
                    </div>
                    <div class="bg-slate-700 p-3 rounded-lg">
                        <span class="text-slate-400">Company/City / الشركة/المدينة:</span> ${supplier.city || 'Not provided'}
                    </div>
                    <div class="bg-slate-700 p-3 rounded-lg">
                        <span class="text-slate-400">Number of Purchases / عدد المراء:</span> ${supplierPurchases.length}
                    </div>
                    <div class="bg-slate-700 p-3 rounded-lg col-span-2">
                        <span class="text-slate-400">Debt (this warehouse) / دين (هذا المستودع):</span> ${scopedDebt.toFixed(2)}
                    </div>
                </div>
                ${purchasesTableHtml}
            `;

            detailsDiv.classList.remove('hidden');
        }

        function closeSupplierDetails() {
            document.getElementById('supplier-details').classList.add('hidden');
        }

        
        let currentPurchaseViewIndex = -1; // -1 means new invoice mode

        function getScopedSuppliers() {
            if (CWID == null) return [];
            const createdByWh = suppliers.filter(s => matchesWarehouse(s, CWID));
            const seenIds = new Set(createdByWh.map(s => String(s.id)));
            getScopedPurchases().forEach(p => {
                if (p.supplierId && !seenIds.has(String(p.supplierId))) {
                    const s = suppliers.find(x => String(x.id) === String(p.supplierId));
                    if (s) {
                        seenIds.add(String(s.id));
                        createdByWh.push(s);
                    }
                }
            });
            return createdByWh;
        }

        function getProductOptionsHTML(selectedId = '') {
            const scoped = getScopedMaterials();
            return '<option value="">Select Product / اختر المنتج</option>' +
                scoped.map(m => `<option value="${m.id}" ${m.id === selectedId ? 'selected' : ''}>${m.name} (${m.code})</option>`).join('');
        }

        function renderPurchaseSuppliers() {
            const select = document.getElementById('purchase-supplier');
            const scoped = getScopedSuppliers();
            select.innerHTML = '<option value="">Select Supplier / اختر المورد</option>' +
                scoped.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
            setNextInvoiceNumber();
        }

        function setNextInvoiceNumber() {
            let maxNum = 0;
            getScopedPurchases().forEach(p => {
                const num = parseInt(p.invoiceNum);
                if (!isNaN(num) && num > maxNum) {
                    maxNum = num;
                }
            });
            document.getElementById('purchase-invoice-num').value = maxNum + 1;
        }

        function addPurchaseRow() {
            const tbody = document.getElementById('purchase-items-table');
            const row = document.createElement('tr');
            row.className = 'border-t border-slate-700';
            row.innerHTML = `
                <td class="px-4 py-2">
                    <select class="item-product w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" onchange="calculatePurchaseTotal()">
                        ${getProductOptionsHTML()}
                    </select>
                </td>
                <td class="px-4 py-2">
                    <input type="number" step="0.01" class="item-capital w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" onchange="calculatePurchaseTotal()">
                </td>
                <td class="px-4 py-2">
                    <input type="number" step="0.01" class="item-retail w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500">
                </td>
                <td class="px-4 py-2">
                    <input type="number" class="item-quantity w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" min="1" onchange="calculatePurchaseTotal()">
                </td>
                <td class="px-4 py-2">
                    <button onclick="removePurchaseRow(this)" class="px-3 py-1 bg-red-600 rounded-lg text-sm">Remove / إزالة</button>
                </td>
            `;
            tbody.appendChild(row);
        }

        function removePurchaseRow(btn) {
            const row = btn.closest('tr');
            row.remove();
            calculatePurchaseTotal();
        }

        function calculatePurchaseTotal() {
            let total = 0;
            const rows = document.querySelectorAll('#purchase-items-table tr');
            rows.forEach(row => {
                const capitalInput = row.querySelector('.item-capital');
                const quantityInput = row.querySelector('.item-quantity');
                if (capitalInput && quantityInput) {
                    const capital = parseFloat(capitalInput.value) || 0;
                    const quantity = parseInt(quantityInput.value) || 0;
                    total += capital * quantity;
                }
            });
            document.getElementById('purchase-total-display').textContent = 'Total Capital Cost / إجمالي تكلفة رأس المال: ' + total.toFixed(2);
            return total;
        }

        function setPurchaseViewMode(isNew) {
            currentPurchaseViewIndex = isNew ? -1 : currentPurchaseViewIndex;
            const commitBtn = document.getElementById('commit-purchase-btn');
            const addRowBtn = document.querySelector('#view-purchase button[onclick="addPurchaseRow()"]');
            const productSelects = document.querySelectorAll('#purchase-items-table .item-product');
            const capitalInputs = document.querySelectorAll('#purchase-items-table .item-capital');
            const retailInputs = document.querySelectorAll('#purchase-items-table .item-retail');
            const quantityInputs = document.querySelectorAll('#purchase-items-table .item-quantity');
            const removeBtns = document.querySelectorAll('#purchase-items-table button[onclick^="removePurchaseRow"]');
            const supplierSelect = document.getElementById('purchase-supplier');
            const paymentSelect = document.getElementById('purchase-payment-method');

            if (isNew) {
                commitBtn.style.display = 'block';
                addRowBtn.style.display = 'inline-block';
                supplierSelect.disabled = false;
                paymentSelect.disabled = false;
                productSelects.forEach(s => s.disabled = false);
                capitalInputs.forEach(i => i.disabled = false);
                retailInputs.forEach(i => i.disabled = false);
                quantityInputs.forEach(i => i.disabled = false);
                removeBtns.forEach(b => b.style.display = 'inline-block');
            } else {
                commitBtn.style.display = 'none';
                addRowBtn.style.display = 'none';
                supplierSelect.disabled = true;
                paymentSelect.disabled = true;
                productSelects.forEach(s => s.disabled = true);
                capitalInputs.forEach(i => i.disabled = true);
                retailInputs.forEach(i => i.disabled = true);
                quantityInputs.forEach(i => i.disabled = true);
                removeBtns.forEach(b => b.style.display = 'none');
            }
        }

        function resetPurchaseForm() {
            // Clear table
            document.getElementById('purchase-items-table').innerHTML = '';
            // Reset inputs
            document.getElementById('purchase-supplier').value = '';
            document.getElementById('purchase-payment-method').value = '';
            calculatePurchaseTotal();
            setNextInvoiceNumber();
            setPurchaseViewMode(true);
            updatePurchaseNavInfo();
        }

        function updatePurchaseNavInfo() {
            const infoEl = document.getElementById('purchase-nav-info');
            const scoped = getScopedPurchases();
            if (currentPurchaseViewIndex === -1) {
                infoEl.textContent = 'New Invoice / فاتورة جديدة';
            } else {
                infoEl.textContent = (currentPurchaseViewIndex + 1) + ' / ' + scoped.length;
            }
        }

        function navigatePurchaseInvoice(direction) {
            const scoped = getScopedPurchases();
            if (scoped.length === 0) return;

            if (currentPurchaseViewIndex === -1) {
                if (direction > 0) {
                    currentPurchaseViewIndex = 0;
                } else {
                    currentPurchaseViewIndex = scoped.length - 1;
                }
            } else {
                currentPurchaseViewIndex += direction;
                if (currentPurchaseViewIndex < 0) {
                    currentPurchaseViewIndex = scoped.length - 1;
                }
                if (currentPurchaseViewIndex >= scoped.length) {
                    currentPurchaseViewIndex = 0;
                }
            }

            displayPurchaseInvoice(scoped[currentPurchaseViewIndex]);
        }

        function displayPurchaseInvoice(invoice) {
            // Set header fields
            document.getElementById('purchase-invoice-num').value = invoice.invoiceNum;
            document.getElementById('purchase-supplier').value = invoice.supplierId || '';
            document.getElementById('purchase-payment-method').value = invoice.paymentMethod || '';

            // Clear table
            const tbody = document.getElementById('purchase-items-table');
            tbody.innerHTML = '';

            // Add items
            if (invoice.items && invoice.items.length > 0) {
                invoice.items.forEach(item => {
                    const row = document.createElement('tr');
                    row.className = 'border-t border-slate-700';
                    row.innerHTML = `
                        <td class="px-4 py-2">
                            <select class="item-product w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500">
                                ${getProductOptionsHTML(item.productId)}
                            </select>
                        </td>
                        <td class="px-4 py-2">
                            <input type="number" step="0.01" class="item-capital w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" value="${item.capitalPrice}">
                        </td>
                        <td class="px-4 py-2">
                            <input type="number" step="0.01" class="item-retail w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" value="${item.retailPrice}">
                        </td>
                        <td class="px-4 py-2">
                            <input type="number" class="item-quantity w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" min="1" value="${item.quantity}">
                        </td>
                        <td class="px-4 py-2">
                            <button onclick="removePurchaseRow(this)" class="px-3 py-1 bg-red-600 rounded-lg text-sm">Remove / إزالة</button>
                        </td>
                    `;
                    tbody.appendChild(row);
                });
            } else {
                
                const row = document.createElement('tr');
                row.className = 'border-t border-slate-700';
                row.innerHTML = `
                    <td class="px-4 py-2">
                        <select class="item-product w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500">
                            ${getProductOptionsHTML(invoice.productId)}
                        </select>
                    </td>
                    <td class="px-4 py-2">
                        <input type="number" step="0.01" class="item-capital w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" value="${invoice.capitalPrice}">
                    </td>
                    <td class="px-4 py-2">
                        <input type="number" step="0.01" class="item-retail w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" value="${invoice.retailPrice}">
                    </td>
                    <td class="px-4 py-2">
                        <input type="number" class="item-quantity w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500" min="1" value="${invoice.quantity}">
                    </td>
                    <td class="px-4 py-2">
                        <button onclick="removePurchaseRow(this)" class="px-3 py-1 bg-red-600 rounded-lg text-sm">Remove / إزالة</button>
                    </td>
                `;
                tbody.appendChild(row);
            }

            document.getElementById('purchase-total-display').textContent = 'Total Capital Cost / إجمالي تكلفة رأس المال: ' + (invoice.totalCapitalCost || 0).toFixed(2);
            setPurchaseViewMode(false);
            updatePurchaseNavInfo();
        }

        function commitPurchaseInvoice() {
            const supplierId = document.getElementById('purchase-supplier').value;
            const paymentMethod = document.getElementById('purchase-payment-method').value;
            const invoiceNum = document.getElementById('purchase-invoice-num').value;

            if (!supplierId) {
                alert('Please select a supplier! / الرجاء اختيار المورد!');
                return;
            }

            if (!paymentMethod) {
                alert('Please select a payment method! / الرجاء اختيار طريقة الدفع!');
                return;
            }

            const rows = document.querySelectorAll('#purchase-items-table tr');
            const items = [];
            let totalCapitalCost = 0;

            for (let row of rows) {
                const productSelect = row.querySelector('.item-product');
                const capitalInput = row.querySelector('.item-capital');
                const retailInput = row.querySelector('.item-retail');
                const quantityInput = row.querySelector('.item-quantity');

                const productId = productSelect.value;
                if (!productId) continue;

                const product = getScopedMaterials().find(m => String(m.id) === String(productId));
                if (!product) continue;

                const capitalPrice = parseFloat(capitalInput.value);
                const retailPrice = parseFloat(retailInput.value);
                const quantity = parseInt(quantityInput.value);

                if (isNaN(capitalPrice) || isNaN(retailPrice) || isNaN(quantity) || quantity <= 0) {
                    alert('Please fill all item fields with valid values! / الرجاء ملء جميع حقول العناصر بقيم صالحة!');
                    return;
                }

                items.push({
                    productId,
                    productName: product.name,
                    capitalPrice,
                    retailPrice,
                    quantity
                });

                totalCapitalCost += capitalPrice * quantity;
            }

            if (items.length === 0) {
                alert('Please add at least one item! / الرجاء إضافة عنصر واحد على الأقل!');
                return;
            }

            // ============================================================
            // SPEC #3: LIQUIDITY GUARD CLAUSE — CASH PURCHASES (نقداً)
            // ============================================================
            if (paymentMethod === 'cash') {
                const activeTreasury = computeTreasuryFund();
                if (totalCapitalCost > activeTreasury) {
                    showToast('عذراً، الرصيد في صندوق المال غير كافٍ لإتمام عملية الشراء النقدي!', 'error');
                    const banner = document.getElementById('liquidity-guard-banner');
                    if (banner) {
                        banner.innerHTML = `
                            <div class="flex items-center justify-between bg-red-900 bg-opacity-80 border-2 border-red-500 p-4 rounded-xl text-red-100 font-semibold text-lg">
                                <span>
                                    ⛔ عذراً، الرصيد في صندوق المال غير كافٍ لإتمام عملية الشراء النقدي!
                                    &nbsp; | &nbsp; المطلوب: <span class="text-red-300 font-black">${totalCapitalCost.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</span>
                                    &nbsp; — المتاح حالياً: <span class="text-amber-300 font-black">${activeTreasury.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</span>
                                </span>
                                <button onclick="this.parentElement.parentElement.innerHTML = ''" class="px-3 py-1 bg-red-800 hover:bg-red-700 rounded-lg transition-all">×</button>
                            </div>`;
                        banner.classList.remove('hidden');
                    }
                    return;
                } else {
                    
                    const supplier = suppliers.find(s => s.id === supplierId);
                    const cashDisbursement = {
                        id: 'TRX-PUR-CASH-' + Date.now().toString() + '-' + Math.floor(Math.random() * 10000),
                        transactionType: 'payment',
                        typeLabelAr: 'مدفوعات',
                        typeLabelEn: 'Cash Purchase Invoice Disbursement',
                        source: 'purchase-invoice',
                        linkedPurchaseInvoiceId: null,   // Set after push below
                        amount: totalCapitalCost,
                        supplierId: supplierId,
                        supplierName: supplier ? supplier.name : 'N/A',
                        date: new Date().toISOString(),
                        notes: `دفعة نقدية فاتورة شراء رقم [${invoiceNum}]`,
                        treasurySnapshotBefore: activeTreasury,
                        treasurySnapshotAfter: null,   // Computed after recording
                        warehouseId: CWID
                    };
                    // Record into cash fund transactions register BEFORE committing invoice
                    cashFundTransactions.push(cashDisbursement);
                    // Compute treasury AFTER to snapshot (object reference is live inside array already)
                    cashDisbursement.treasurySnapshotAfter = computeTreasuryFund();
                    cashDisbursement.linkedPurchaseInvoiceId = '(pending)';
                    localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));
                }
            }

            const supplier = suppliers.find(s => s.id === supplierId);

            const invoice = {
                id: Date.now().toString(),
                items,
                supplierId,
                supplier: supplier ? supplier.name : '',
                invoiceNum,
                paymentMethod,
                totalCapitalCost,
                date: new Date().toISOString(),
                warehouseId: WAREHOUSE_CONTEXT.warehouseId
            };
            // Back-link the disbursement txn above to the correct purchase invoice id
            const lastCashTxn = cashFundTransactions[cashFundTransactions.length - 1];
            if (paymentMethod === 'cash' && lastCashTxn && lastCashTxn.source === 'purchase-invoice' && (!lastCashTxn.linkedPurchaseInvoiceId || lastCashTxn.linkedPurchaseInvoiceId === '(pending)')) {
                lastCashTxn.linkedPurchaseInvoiceId = invoice.id;
                localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));
            }

            purchaseInvoices.push(invoice);
            localStorage.setItem('crm_purchases', JSON.stringify(purchaseInvoices));

            // Update cash balance or supplier debt
            if (paymentMethod === 'cash') {
                // Keep legacy cashBalance register synchronized (used in delete/sales reversals)
                cashBalance -= totalCapitalCost;
                persistCashBalance();
            } else if (paymentMethod === 'deferred' && supplier) {
                // Initialize debt if not present
                if (!supplier.debt) supplier.debt = 0;
                supplier.debt += totalCapitalCost;
                localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));
            }

            // Update inventory for each item (WAREHOUSE AWARE)
            items.forEach(item => {
                let invItem = findInventoryItem(item.productId);
                if (invItem) {
                    invItem.quantity += item.quantity;
                    invItem.capitalPrice = item.capitalPrice;
                    invItem.retailPrice = item.retailPrice;
                    invItem.currency = SYSTEM_CURRENCY_CODE;   // System-wide SYP lock
                    // Ensure minThreshold exists for existing items
                    if (invItem.minThreshold === undefined) invItem.minThreshold = 5;
                } else {
                    const product = getScopedMaterials().find(m => String(m.id) === String(item.productId));
                    invItem = {
                        productId: item.productId,
                        productName: item.productName,
                        productCode: product ? product.code : '',
                        quantity: item.quantity,
                        capitalPrice: item.capitalPrice,
                        retailPrice: item.retailPrice,
                        currency: SYSTEM_CURRENCY_CODE,   // System-wide SYP lock
                        minThreshold: 5,
                        warehouseId: CWID
                    };
                    inventory.push(invItem);
                }
            });
            localStorage.setItem('inventory', JSON.stringify(inventory));

            // Add transactions to material movement ledger for each item (WAREHOUSE AWARE)
            items.forEach(item => {
                const transaction = {
                    id: Date.now().toString() + '-' + item.productId,
                    invoiceNum: invoiceNum,
                    supplierId: supplierId,
                    supplier: supplier ? supplier.name : '',
                    productId: item.productId,
                    productName: item.productName,
                    date: invoice.date,
                    type: 'purchase',
                    typeLabel: 'عملية شراء',
                    transactionCategory: 'purchase',
                    quantity: item.quantity,
                    unitPrice: item.capitalPrice,
                    totalCost: item.capitalPrice * item.quantity,
                    warehouseId: CWID
                };
                materialMovementLedger.push(transaction);
            });
            localStorage.setItem('material_movement_ledger', JSON.stringify(materialMovementLedger));

            // ============================================================
            // SPEC #1: INSTANT TRANSACT + LIVE DATA GRID RENDERING
            // SPEC #2: SUCCESS TOAST NOTIFICATION (EXACT ARABIC TEXT)
            // ============================================================
            const NEW_PURCHASE_ID = invoice.id;
            const NEW_PURCHASE_INV_NUM = invoice.invoiceNum;

            // --- Clear the liquidity guard banner first if it exists ---
            const guardBanner = document.getElementById('liquidity-guard-banner');
            if (guardBanner) {
                guardBanner.innerHTML = '';
                guardBanner.classList.add('hidden');
            }

            // --- Reset the input form grid cleanly to baseline (Spec #2 first half) ---
            resetPurchaseForm();
            addPurchaseRow();   // Ensure a fresh empty row is immediately available (clean default baseline)

            // --- Re-render all 3 live data grids INSTANTLY (no page reload) ---
            renderPurchases();                 // سجل الفواتير الحالية — the purchases data table
            renderMaterialLedger();            // Omni-channel ledger
            if (window.renderInventoryKPIs) renderInventoryKPIs();  // 4 Inventory KPI cards
            if (window.refreshTreasuryDisplays) refreshTreasuryDisplays();  // صندوق المال
            if (window.renderAnalytics) renderAnalytics();  // Analytics engine
            if (window.renderCashFundHistory) renderCashFundHistory();  // Cash fund txn log
            if (window.renderSuppliers) renderSuppliers();  // Supplier debt ledgers

            // --- Highlight the NEWLY INSERTED purchase row with SMOOTH PULSE animation ---
            // (Spec #1: "instantly appends/re-renders the newly committed record")
            setTimeout(() => {
                const tbody = document.getElementById('purchases-table');
                if (tbody) {
                    // Find the newly-added <tr> (in renderPurchases we use purchase id in onclick)
                    const allRows = tbody.querySelectorAll('tr');
                    let targetRow = null;
                    allRows.forEach(tr => {
                        const editBtnHtml = `openPurchasePricingEditor('${NEW_PURCHASE_ID}')`;
                        const viewBtnHtml = `viewPurchaseInvoice('${NEW_PURCHASE_ID}')`;
                        if (tr.innerHTML.indexOf(editBtnHtml) !== -1 || tr.innerHTML.indexOf(viewBtnHtml) !== -1) {
                            targetRow = tr;
                        }
                    });
                    if (targetRow) {
                        // Initial gold highlight pulse
                        targetRow.classList.add('transition-all', 'duration-500', 'bg-green-600', 'bg-opacity-40', 'ring-2', 'ring-green-400', 'ring-inset', 'scale-[1.005]');
                        // Fade back to normal baseline after 2200ms
                        setTimeout(() => {
                            targetRow.classList.remove('bg-green-600', 'bg-opacity-40', 'ring-2', 'ring-green-400', 'ring-inset', 'scale-[1.005]');
                            targetRow.classList.add('bg-transparent');
                        }, 2200);
                        // Also smoothly scroll the table's viewport to the brand-new row
                        targetRow.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
                    }
                }
            }, 120);

            // --- SPEC #2: GREEN SUCCESS TOAST WITH EXACT VERBATIM ARABIC TEXT ---
            showToast('تم الشراء بنظام وحفظ الفاتورة بنجاح!', 'success');
        }

        function renderPurchases() {
            const tbody = document.getElementById('purchases-table');
            const scoped = getScopedPurchases();
            tbody.innerHTML = scoped.map(p => {
                let itemsText = '';
                if (p.items && p.items.length > 0) {
                    itemsText = p.items.map(i => `${i.productName} x${i.quantity}`).join(', ');
                } else {
                    itemsText = `${p.productName} x${p.quantity}`;
                }
                const paymentText = p.paymentMethod === 'cash' ? 'نقداً' : 'آجل';
                return `
                    <tr class="border-t border-slate-700">
                        <td class="px-4 py-2">${p.invoiceNum}</td>
                        <td class="px-4 py-2">${p.supplier}</td>
                        <td class="px-4 py-2">${itemsText}</td>
                        <td class="px-4 py-2">${(p.totalCapitalCost || 0).toFixed(2)}</td>
                        <td class="px-4 py-2">${paymentText}</td>
                        <td class="px-4 py-2 flex gap-1 flex-wrap">
                            <button onclick="viewPurchaseInvoice('${p.id}')" class="px-3 py-1 bg-blue-600 rounded-lg text-sm mr-1">View / عرض</button>
                            <button onclick="openItemizedPurchaseDetails('${p.id}')" class="px-3 py-1 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm transition-all">تفاصيل المشتريات</button>
                            <button onclick="openPurchasePricingEditor('${p.id}')" class="px-3 py-1 bg-amber-600 hover:bg-amber-700 rounded-lg text-sm text-white font-semibold transition-all shadow-sm">✎ تعديل الأسعار</button>
                            <button onclick="deletePurchaseInvoice('${p.id}')" class="px-3 py-1 bg-red-600 rounded-lg text-sm">حذف الفاتورة</button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function viewPurchaseInvoice(id) {
            const scoped = getScopedPurchases();
            const index = scoped.findIndex(p => p.id === id);
            if (index !== -1) {
                currentPurchaseViewIndex = index;
                displayPurchaseInvoice(scoped[index]);
            }
        }

        function deletePurchaseInvoice(id) {
            if (confirm('Are you sure? / هل أنت متأكد من حذف الفاتورة؟')) {
                const invoice = purchaseInvoices.find(p => p.id === id);
                if (invoice) {
                    // Get items to process
                    const items = invoice.items || [{
                        productId: invoice.productId,
                        productName: invoice.productName,
                        quantity: invoice.quantity,
                        capitalPrice: invoice.capitalPrice
                    }];

                    // Reverse inventory for each item - WAREHOUSE AWARE
                    items.forEach(item => {
                        const invItem = findInventoryItem(item.productId);
                        if (invItem) {
                            invItem.quantity -= item.quantity;
                            if (invItem.quantity <= 0) {
                                inventory = inventory.filter(i => !(String(i.productId) === String(item.productId) && matchesWarehouse(i, CWID)));
                            }
                        }

                        // Add deletion transaction to material movement ledger for each item
                        const transaction = {
                            id: Date.now().toString() + '-' + item.productId,
                            invoiceNum: invoice.invoiceNum,
                            supplierId: invoice.supplierId,
                            supplier: invoice.supplier,
                            productId: item.productId,
                            productName: item.productName,
                            date: new Date().toISOString(),
                            type: 'purchase-deletion',
                            typeLabel: 'حذف فاتورة شراء',
                            transactionCategory: 'purchase-deletion',
                            quantity: -item.quantity,
                            unitPrice: item.capitalPrice,
                            totalCost: -(item.capitalPrice * item.quantity),
                            warehouseId: (invoice.warehouseId != null) ? invoice.warehouseId : CWID
                        };
                        materialMovementLedger.push(transaction);
                    });

                    localStorage.setItem('inventory', JSON.stringify(inventory));
                    localStorage.setItem('material_movement_ledger', JSON.stringify(materialMovementLedger));

                    // Reverse cash/debt + mirror liquidity rollback register
                    if (invoice.paymentMethod === 'cash' && invoice.totalCapitalCost) {
                        // Legacy sync register
                        cashBalance += invoice.totalCapitalCost;
                        persistCashBalance();

                        // ===== SPEC #3b MIRROR ROLLBACK =====
                        const rollbackReceipt = {
                            id: 'TRX-DEL-PUR-ROLLBACK-' + Date.now().toString() + '-' + Math.floor(Math.random() * 10000),
                            transactionType: 'receipt',
                            typeLabelAr: 'مقبوضات',
                            typeLabelEn: 'Cash Purchase Deletion / Rollback to Treasury',
                            source: 'purchase-deletion-rollback',
                            linkedDeletedPurchaseInvoiceId: invoice.id,
                            amount: invoice.totalCapitalCost,
                            supplierId: invoice.supplierId || null,
                            supplierName: invoice.supplier || 'N/A',
                            date: new Date().toISOString(),
                            notes: `إلغاء فاتورة شراء رقم [${invoice.invoiceNum}] - إعادة رصيد إلى صندوق المال`,
                            treasurySnapshotBefore: computeTreasuryFund(),
                            treasurySnapshotAfter: null,
                            warehouseId: (invoice.warehouseId != null) ? invoice.warehouseId : CWID
                        };
                        cashFundTransactions.push(rollbackReceipt);
                        rollbackReceipt.treasurySnapshotAfter = computeTreasuryFund();
                        localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));
                    } else if (invoice.paymentMethod === 'deferred' && invoice.supplierId && invoice.totalCapitalCost) {
                        const supplier = suppliers.find(s => s.id === invoice.supplierId);
                        if (supplier && supplier.debt) {
                            supplier.debt -= invoice.totalCapitalCost;
                            if (supplier.debt < 0) supplier.debt = 0;
                            localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));
                        }
                    }
                }

                purchaseInvoices = purchaseInvoices.filter(p => p.id !== id);
                localStorage.setItem('crm_purchases', JSON.stringify(purchaseInvoices));
                renderPurchases();
                renderMaterialLedger();
                if (window.renderAnalytics) renderAnalytics();
            }
        }

        // ============================================================
        // SPEC #2: POST-SAVE PURCHASE INVOICE PRICING MODIFICATION ENGINE
        // ============================================================
        let _editedPurchaseInvoiceId = null;   // Track which purchase is being edited

        function openPurchasePricingEditor(purchaseInvoiceId) {
            const inv = purchaseInvoices.find(p => p.id === purchaseInvoiceId);
            if (!inv) {
                showToast('Purchase invoice not found! / لم يتم العثور على فاتورة الشراء!', 'error');
                return;
            }
            _editedPurchaseInvoiceId = purchaseInvoiceId;

            // Normalize items array (handle legacy single-item invoices)
            const normalizedItems = inv.items && inv.items.length > 0
                ? inv.items.map((it, i) => ({
                    idx: i,
                    productId: it.productId,
                    productName: it.productName,
                    quantity: it.quantity,
                    oldCapital: parseFloat(it.capitalPrice || 0),
                    oldRetail: parseFloat(it.retailPrice || 0)
                }))
                : [{
                    idx: 0,
                    productId: inv.productId,
                    productName: inv.productName,
                    quantity: inv.quantity,
                    oldCapital: parseFloat(inv.capitalPrice || 0),
                    oldRetail: parseFloat(inv.retailPrice || 0)
                }];

            // Header Summary Cards
            const paymentAr = inv.paymentMethod === 'cash' ? 'نقداً / Cash' : 'آجل / Deferred';
            const headerEl = document.getElementById('purchase-pricing-editor-header');
            headerEl.innerHTML = `
                <div class="bg-slate-700 p-3 rounded-lg border border-slate-600">
                    <p class="text-xs text-slate-400 mb-1">Invoice # / رقم الفاتورة</p>
                    <p class="text-xl font-black text-blue-400">${inv.invoiceNum}</p>
                </div>
                <div class="bg-slate-700 p-3 rounded-lg border border-slate-600">
                    <p class="text-xs text-slate-400 mb-1">Supplier / المورد</p>
                    <p class="text-base font-bold text-slate-100">${inv.supplier || 'N/A'}</p>
                </div>
                <div class="bg-slate-700 p-3 rounded-lg border border-slate-600">
                    <p class="text-xs text-slate-400 mb-1">Date / التاريخ</p>
                    <p class="text-base font-semibold text-slate-100">${new Date(inv.date).toLocaleDateString('ar-SA')}</p>
                </div>
                <div class="bg-slate-700 p-3 rounded-lg border border-slate-600">
                    <p class="text-xs text-slate-400 mb-1">Payment Method / طريقة الدفع</p>
                    <p class="text-base font-bold text-amber-400">${paymentAr}</p>
                </div>
            `;

            // Editor table body with inputs
            const tbodyEl = document.getElementById('purchase-pricing-editor-table');
            tbodyEl.innerHTML = normalizedItems.map((it) => `
                <tr class="border-t border-slate-700 item-editor-row" data-idx="${it.idx}">
                    <td class="px-3 py-3 text-slate-500 font-bold">${it.idx + 1}</td>
                    <td class="px-3 py-3 font-semibold">
                        ${it.productName}
                        <input type="hidden" class="pp-product-name" value="${it.productName}">
                        <input type="hidden" class="pp-product-id" value="${it.productId}">
                    </td>
                    <td class="px-3 py-3">
                        <input type="number" min="0" step="1"
                            class="pp-quantity w-full bg-slate-700 border border-slate-600 rounded-lg px-2 py-2 text-center font-semibold"
                            value="${it.quantity}" oninput="recalcPurchasePricingEditor()">
                    </td>
                    <td class="px-3 py-3 text-amber-300 font-bold text-center">${it.oldCapital.toFixed(2)}</td>
                    <td class="px-3 py-3">
                        <input type="number" min="0" step="0.01"
                            class="pp-new-capital w-full bg-amber-900 bg-opacity-25 border border-amber-700 border-opacity-50 rounded-lg px-2 py-2 text-amber-200 font-bold text-right"
                            value="${it.oldCapital.toFixed(2)}" oninput="recalcPurchasePricingEditor()">
                    </td>
                    <td class="px-3 py-3 text-blue-300 font-bold text-center">${it.oldRetail.toFixed(2)}</td>
                    <td class="px-3 py-3">
                        <input type="number" min="0" step="0.01"
                            class="pp-new-retail w-full bg-blue-900 bg-opacity-25 border border-blue-700 border-opacity-50 rounded-lg px-2 py-2 text-blue-200 font-bold text-right"
                            value="${it.oldRetail.toFixed(2)}" oninput="recalcPurchasePricingEditor()">
                    </td>
                    <td class="px-3 py-3 text-right font-bold text-green-400">
                        <span class="pp-item-subtotal">${(it.oldCapital * it.quantity).toFixed(2)}</span>
                    </td>
                </tr>
            `).join('');

            const warnEl = document.getElementById('purchase-pricing-editor-warning');
            warnEl.innerHTML = `
                <div class="flex items-start gap-2 p-3 bg-slate-700 rounded-lg border border-slate-600">
                    <span class="text-amber-400 text-lg">ℹ️</span>
                    <div>
                        <p class="text-amber-300 font-semibold">تعديل الأسعار يؤثر تلقائياً على:</p>
                        <ul class="text-slate-300 text-xs mt-1 list-disc list-inside">
                            <li>القيمة الإجمالية لفاتورة الشراء (Capital Total)</li>
                            <li>أسعار المخزون النشطة للمواد المعنية في إدارة المخزون</li>
                            <li>صندوق المال وأرقام المحاسبة المالية في دراسة حركة المبيعات</li>
                            <li>هامش الربح في فواتير المبيعات المستقبلية لهذه المواد</li>
                        </ul>
                    </div>
                </div>
            `;

            // Open modal
            const modal = document.getElementById('purchase-pricing-editor-modal');
            modal.classList.remove('hidden');
            modal.classList.add('flex');

            // Initial recalc
            recalcPurchasePricingEditor();
        }

        function recalcPurchasePricingEditor() {
            const rows = document.querySelectorAll('#purchase-pricing-editor-table tr.item-editor-row');
            let newTotalCapital = 0;
            rows.forEach(row => {
                const qty = parseFloat(row.querySelector('.pp-quantity').value) || 0;
                const nc = parseFloat(row.querySelector('.pp-new-capital').value) || 0;
                const subtotal = qty * nc;
                row.querySelector('.pp-item-subtotal').textContent = subtotal.toFixed(2);
                newTotalCapital += subtotal;
            });
            const inv = purchaseInvoices.find(p => p.id === _editedPurchaseInvoiceId);
            const oldTotal = parseFloat(inv ? inv.totalCapitalCost : 0) || 0;
            const delta = newTotalCapital - oldTotal;
            const deltaClass = delta > 0 ? 'text-red-400' : (delta < 0 ? 'text-green-400' : 'text-slate-400');
            const deltaSign = delta > 0 ? '+' : '';

            const tfoot = document.getElementById('purchase-pricing-editor-footer');
            tfoot.innerHTML = `
                <tr>
                    <td colspan="6" class="px-4 py-3 text-right text-lg font-semibold text-slate-300">إجمالي رأس المال القديم / Old Capital Total</td>
                    <td colspan="2" class="px-4 py-3 text-left text-xl font-bold text-amber-300">${oldTotal.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</td>
                </tr>
                <tr class="border-t border-slate-600">
                    <td colspan="6" class="px-4 py-3 text-right text-lg font-semibold text-slate-300">إجمالي رأس المال الجديد / New Capital Total</td>
                    <td colspan="2" class="px-4 py-3 text-left text-2xl font-black text-amber-400">${newTotalCapital.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}</td>
                </tr>
                <tr class="border-t-2 border-slate-600">
                    <td colspan="6" class="px-4 py-3 text-right text-xl font-bold ${deltaClass}">
                        الفرق (Delta) / التعديل المالي على قيمة الفاتورة
                    </td>
                    <td colspan="2" class="px-4 py-3 text-left text-2xl font-black ${deltaClass}">
                        ${deltaSign}${delta.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}
                    </td>
                </tr>
            `;
        }

        function closePurchasePricingEditor() {
            const modal = document.getElementById('purchase-pricing-editor-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            _editedPurchaseInvoiceId = null;
        }

        function savePurchasePricingEdits() {
            const inv = purchaseInvoices.find(p => p.id === _editedPurchaseInvoiceId);
            if (!inv) {
                showToast('Purchase invoice context lost! / فقدت سياق الفاتورة!', 'error');
                closePurchasePricingEditor();
                return;
            }
            const rows = document.querySelectorAll('#purchase-pricing-editor-table tr.item-editor-row');
            if (!rows || rows.length === 0) {
                showToast('No editable items! / لا توجد عناصر للتعديل!', 'error');
                return;
            }

            const newItems = [];
            let newTotalCapital = 0;
            let updatedInventoryCount = 0;
            const invIdCopy = inv.id;
            const oldTotal = parseFloat(inv.totalCapitalCost || 0);
            const wasCash = inv.paymentMethod === 'cash';

            // ===== 1. Collect new item values & recalc invoice totals =====
            rows.forEach(row => {
                const productId = row.querySelector('.pp-product-id').value;
                const productName = row.querySelector('.pp-product-name').value;
                const quantity = Math.max(0, parseInt(row.querySelector('.pp-quantity').value) || 0);
                const newCapital = parseFloat(row.querySelector('.pp-new-capital').value) || 0;
                const newRetail = parseFloat(row.querySelector('.pp-new-retail').value) || 0;

                newItems.push({
                    productId: productId,
                    productName: productName,
                    quantity: quantity,
                    capitalPrice: newCapital,
                    retailPrice: newRetail
                });
                newTotalCapital += (newCapital * quantity);

                // ===== 2. Dynamically push to INVENTORY warehouse (WAREHOUSE AWARE) =====
                const invItem = findInventoryItem(productId);
                if (invItem) {
                    // Keep the existing stock quantity intact; only overwrite the capital and retail prices
                    invItem.capitalPrice = newCapital;
                    invItem.retailPrice = newRetail;
                    invItem.currency = SYSTEM_CURRENCY_CODE;
                    updatedInventoryCount++;
                }
                // (Note: products not currently in inventory don't get auto-created, since this is a pricing edit — only existing stock adjusts)
            });
            if (updatedInventoryCount > 0) {
                localStorage.setItem('inventory', JSON.stringify(inventory));
            }

            // ===== 3. Update purchase invoice itself =====
            const delta = newTotalCapital - oldTotal;
            inv.items = newItems;
            // For legacy compat, also rewrite single-item shortcuts
            if (newItems.length === 1) {
                inv.productId = newItems[0].productId;
                inv.productName = newItems[0].productName;
                inv.quantity = newItems[0].quantity;
                inv.capitalPrice = newItems[0].capitalPrice;
                inv.retailPrice = newItems[0].retailPrice;
            }
            inv.totalCapitalCost = newTotalCapital;
            localStorage.setItem('crm_purchases', JSON.stringify(purchaseInvoices));

            // ===== 4. Retroactive financial adjustments (treasury, supplier debt, cash fund audit) =====
            if (Math.abs(delta) > 0.00001) {
                const trxDate = new Date().toISOString();
                if (wasCash) {
                    // Legacy cashBalance register delta-sync
                    cashBalance -= delta;   // If total increased (delta>0), cashBalance drops further
                    persistCashBalance();

                    // Auditable treasury adjustment via cashFundTransactions ledger
                    const cashTreasuryAdj = {
                        id: 'TRX-PUR-PRICE-ADJ-' + Date.now().toString() + '-' + Math.floor(Math.random() * 10000),
                        transactionType: delta > 0 ? 'payment' : 'receipt',
                        typeLabelAr: delta > 0 ? 'مدفوعات' : 'مقبوضات',
                        typeLabelEn: 'Purchase Invoice Pricing Retro Adjustment',
                        source: 'purchase-pricing-adjustment',
                        linkedPurchaseInvoiceId: invIdCopy,
                        amount: Math.abs(delta),
                        supplierId: inv.supplierId || null,
                        supplierName: inv.supplier || 'N/A',
                        date: trxDate,
                        notes: `تعديل أسعار لاحق لفاتورة شراء رقم [${inv.invoiceNum}] — الفرق: ${delta > 0 ? '+' : ''}${delta.toFixed(2)}`,
                        delta: delta,
                        treasurySnapshotBefore: computeTreasuryFund(),
                        treasurySnapshotAfter: null,
                        warehouseId: (inv.warehouseId != null) ? inv.warehouseId : CWID
                    };
                    cashFundTransactions.push(cashTreasuryAdj);
                    cashTreasuryAdj.treasurySnapshotAfter = computeTreasuryFund();
                    localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));
                } else if (inv.paymentMethod === 'deferred' && inv.supplierId) {
                    const supplier = suppliers.find(s => s.id === inv.supplierId);
                    if (supplier) {
                        // Increase/Decrease the supplier debt accordingly to match new invoice capital
                        supplier.debt = Math.max(0, (parseFloat(supplier.debt || 0) + delta));
                        localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));
                    }
                }
            }

            // ===== 5. Re-run ALL financial treasury calcs downstream & refresh all views =====
            if (window.refreshTreasuryDisplays) refreshTreasuryDisplays();
            renderPurchases();
            if (window.renderInventory) renderInventory();
            renderMaterialLedger();
            if (window.renderSuppliers) renderSuppliers();
            if (window.renderAnalytics) renderAnalytics();
            if (window.renderCashFundHistory) renderCashFundHistory();
            if (window.renderSupplierPaymentsHistory) renderSupplierPaymentsHistory();

            closePurchasePricingEditor();
            showToast(`تم تعديل الأسعار وإعادة حساب قيمة الفاتورة! الفرق: ${delta > 0 ? '+' : ''}${delta.toFixed(2)} ${SYSTEM_CURRENCY_DISPLAY}`, 'success');
        }

        // Inventory
        function renderInventoryKPIs() {
            const defaultMinThreshold = 5;
            const scopedInv = getScopedInventory();

            // Card 1: Total Physical Units
            const totalUnits = scopedInv.reduce((sum, i) => sum + (i.quantity || 0), 0);
            const kpiUnits = document.getElementById('kpi-total-units');
            if (kpiUnits) kpiUnits.textContent = totalUnits;

            // Card 2: Inventory Capital Value
            const capitalValue = scopedInv.reduce((sum, i) => {
                return sum + ((i.quantity || 0) * (parseFloat(i.capitalPrice) || 0));
            }, 0);
            const kpiCapital = document.getElementById('kpi-capital-value');
            if (kpiCapital) kpiCapital.textContent = capitalValue.toFixed(2);

            // Card 3: Critical Low-Stock Count (below min threshold)
            const criticalCount = scopedInv.filter(i => {
                const threshold = (i.minThreshold !== undefined) ? i.minThreshold : defaultMinThreshold;
                return (i.quantity || 0) < threshold;
            }).length;
            const kpiCritical = document.getElementById('kpi-critical-count');
            if (kpiCritical) kpiCritical.textContent = criticalCount;

            // Card 4: Today's Sales Count (line items in completed sales invoices for today)
            const today = new Date().toISOString().split('T')[0];
            let todayLineItems = 0;
            getScopedSalesInvoices().forEach(inv => {
                const invDate = new Date(inv.date).toISOString().split('T')[0];
                if (invDate === today) {
                    if (inv.items) {
                        inv.items.forEach(item => todayLineItems += (item.quantity || 0));
                    } else {
                        todayLineItems += (inv.quantity || 0);
                    }
                }
            });
            const kpiTodaySales = document.getElementById('kpi-today-sales');
            if (kpiTodaySales) kpiTodaySales.textContent = todayLineItems;
        }

        function renderInventory() {
            renderInventoryKPIs();
            const tbody = document.getElementById('inventory-table');
            const defaultMinThreshold = 5;
            const visibleInventory = getScopedInventory();
            tbody.innerHTML = visibleInventory.map(i => {
                const threshold = (i.minThreshold !== undefined) ? i.minThreshold : defaultMinThreshold;
                const isCritical = (i.quantity || 0) < threshold;
                return `
                <tr class="border-t border-slate-700">
                    <td class="px-6 py-4">${i.productCode}</td>
                    <td class="px-6 py-4">${i.productName}</td>
                    <td class="px-6 py-4 ${isCritical ? 'text-red-400 font-bold' : ''}">${i.quantity}</td>
                    <td class="px-6 py-4">${i.capitalPrice} ${SYSTEM_CURRENCY_DISPLAY}</td>
                    <td class="px-6 py-4">${i.retailPrice} ${SYSTEM_CURRENCY_DISPLAY}</td>
                    <td class="px-6 py-4 flex gap-2">
                        <button onclick="editInventoryQuantity('${i.productId}')" class="px-3 py-1 bg-blue-600 rounded-lg text-sm">تعديل الكمية يدوياً</button>
                        <button onclick="deleteInventoryItem('${i.productId}')" class="px-3 py-1 bg-red-600 rounded-lg text-sm">تصفير السجل</button>
                    </td>
                </tr>
            `}).join('');
        }

        function editInventoryQuantity(productId) {
            const invItem = findInventoryItem(productId);
            if (!invItem) return;
            const newQty = prompt('Enter new quantity: / أدخل الكمية الجديدة:', invItem.quantity);
            if (newQty !== null) {
                const qty = parseInt(newQty);
                if (!isNaN(qty)) {
                    if (qty <= 0) {
                        inventory = inventory.filter(i => !(String(i.productId) === String(productId) && matchesWarehouse(i, CWID)));
                    } else {
                        invItem.quantity = qty;
                    }
                    localStorage.setItem('inventory', JSON.stringify(inventory));
                    renderInventory();
                }
            }
        }

        function deleteInventoryItem(productId) {
            if (confirm('Are you sure? / هل أنت متأكد من تصفير هذا السجل؟')) {
                inventory = inventory.filter(i => !(String(i.productId) === String(productId) && matchesWarehouse(i, CWID)));
                localStorage.setItem('inventory', JSON.stringify(inventory));
                renderInventory();
            }
        }

        // Chat Parser with Processing Modal
        function showProcessingModal() {
            document.getElementById('processing-modal').classList.remove('hidden');
            document.getElementById('processing-modal').classList.add('flex');
            document.getElementById('processing-steps').innerHTML = '';
            document.getElementById('processing-progress').style.width = '0%';
        }

        function hideProcessingModal() {
            document.getElementById('processing-modal').classList.add('hidden');
            document.getElementById('processing-modal').classList.remove('flex');
        }

        function addProcessingStep(text, delay, isCompleted = false) {
            return new Promise(resolve => {
                setTimeout(() => {
                    const stepsDiv = document.getElementById('processing-steps');
                    const stepElement = document.createElement('div');
                    stepElement.className = 'step-item flex items-center gap-2 text-slate-300';
                    stepElement.innerHTML = `
                        <span class="text-lg">${isCompleted ? '✓' : '○'}</span>
                        <span>${text}</span>
                    `;
                    stepsDiv.appendChild(stepElement);

                    setTimeout(() => {
                        stepElement.classList.add('visible');
                        if (isCompleted) {
                            stepElement.classList.add('completed');
                        }
                    }, 50);

                    resolve();
                }, delay);
            });
        }

        function updateProgress(percent) {
            document.getElementById('processing-progress').style.width = percent + '%';
        }

        // Helper: Arabic number to digit (extended)
        function arabicNumberToDigit(text) {
            const arabicNumbers = {
                'صفر': 0, 'واحد': 1, 'اثنان': 2, 'ثلاثة': 3, 'أربعة': 4,
                'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'ثمانية': 8, 'تسعة': 9, 'عشرة': 10,
                'اثني عشر': 12, 'اثنا عشر': 12, 'ثلاثة عشر': 13, 'أربعة عشر': 14,
                'خمسة عشر': 15, 'ستة عشر': 16, 'سبعة عشر': 17, 'ثمانية عشر': 18,
                'تسعة عشر': 19, 'عشرون': 20, 'زوج': 2
            };
            let num = arabicNumbers[text.trim()];
            if (typeof num === 'number') return num;
            // Try to parse as digit
            num = parseInt(text.trim());
            if (!isNaN(num)) return num;
            return 1; // default to 1 if not found
        }

        // Helper: Extract name
        function extractName(text) {
            const nameIndicators = ['اسمي', 'الزبون', 'العميل'];
            const words = text.split(/\s+/);
            for (let i = 0; i < words.length; i++) {
                if (nameIndicators.includes(words[i].trim()) && i + 1 < words.length) {
                    return words[i + 1].trim();
                }
            }
            return '';
        }

        // Helper: Extract city/country
        function extractCity(text) {
            const arabicCountries = ['سوريا', 'لبنان', 'العراق', 'السعودية', 'مصر', 'الأردن'];
            const cityIndicators = ['من', 'في'];
            const words = text.split(/\s+/);

            // Check for country first
            for (const country of arabicCountries) {
                if (text.includes(country)) {
                    return country;
                }
            }

            // Check for indicators
            for (let i = 0; i < words.length; i++) {
                if (cityIndicators.includes(words[i].trim()) && i + 1 < words.length) {
                    return words[i + 1].trim();
                }
            }
            return '';
        }

        // Helper: Extract multiple products with quantities
        function extractItems(text) {
            const items = [];
            const words = text.split(/\s+/);
            const scopedMat = getScopedMaterials();

            // Find all product matches with their positions (WAREHOUSE SCOPED)
            for (const material of scopedMat) {
                const productIndex = text.indexOf(material.name);
                if (productIndex !== -1) {
                    // Find quantity near this product
                    let quantity = 1;

                    // Check preceding words for quantity
                    const surroundingText = text.substring(Math.max(0, productIndex - 50), productIndex + material.name.length + 50);
                    const surroundingWords = surroundingText.split(/\s+/);

                    // Look for digits or arabic numbers near product
                    for (let i = 0; i < surroundingWords.length; i++) {
                        const word = surroundingWords[i].trim();
                        const num = arabicNumberToDigit(word);
                        if (typeof num === 'number') {
                            quantity = num;
                            break;
                        }
                    }

                    // Check for quantity indicators like "عدد"
                    const quantityIndicators = ['عدد'];
                    for (let i = 0; i < words.length; i++) {
                        if (quantityIndicators.includes(words[i].trim()) && i + 1 < words.length) {
                            const num = arabicNumberToDigit(words[i + 1].trim());
                            if (typeof num === 'number') {
                                quantity = num;
                                // Check if this quantity is near our product
                                const prodWordIndex = words.indexOf(material.name.split(' ')[0]);
                                if (Math.abs(i - prodWordIndex) < 5) {
                                    break;
                                }
                            }
                        }
                    }

                    items.push({
                        productId: material.id,
                        productName: material.name,
                        quantity: quantity
                    });
                }
            }

            // Remove duplicates (same product)
            const uniqueItems = [];
            const seenProducts = new Set();
            for (const item of items) {
                if (!seenProducts.has(item.productId)) {
                    seenProducts.add(item.productId);
                    uniqueItems.push(item);
                }
            }

            return uniqueItems;
        }

        // Helper: Extract phone number
        function extractPhone(text) {
            const phoneMatch = text.match(/09\d{8}/); // Common format: 09 followed by 8 digits
            if (phoneMatch) {
                return phoneMatch[0];
            }
            return '';
        }

        // Helper: Extract payment method
        function extractPaymentMethod(text) {
            if (text.includes('شام كاش')) return 'شام كاش';
            if (text.includes('كاش')) return 'كاش';
            if (text.includes('بطاقة')) return 'بطاقة';
            return '';
        }

        async function parseChat() {
            const text = document.getElementById('chat-input').value;
            const data = {
                customerName: '',
                city: '',
                items: [],
                phone: '',
                email: '',
                paymentMethod: ''
            };

            // Show processing modal
            showProcessingModal();

            // Step 1: Initializing
            await addProcessingStep('Initializing AI Engine...', 0);
            updateProgress(10);
            await addProcessingStep('✓ Initialization complete', 500, true);

            // Step 2: Parsing Text
            await addProcessingStep('Parsing input text...', 500);
            updateProgress(30);

            data.customerName = extractName(text);
            data.city = extractCity(text);
            data.items = extractItems(text);
            data.phone = extractPhone(text);
            data.paymentMethod = extractPaymentMethod(text);

            await addProcessingStep('✓ Text parsed successfully', 500, true);

            // Step 3: Matching Products
            await addProcessingStep('Matching products in database...', 500);
            updateProgress(60);
            await addProcessingStep('✓ Products matched', 500, true);

            // Step 4: Validating data
            await addProcessingStep('Validating extracted data...', 500);
            updateProgress(80);
            await addProcessingStep('✓ Data validation complete', 500, true);

            // Step 5: Finalizing
            await addProcessingStep('Finalizing extraction...', 500);
            updateProgress(100);
            await addProcessingStep('✓ Extraction successful!', 500, true);

            // Hide modal after a short delay
            setTimeout(() => {
                hideProcessingModal();

                if (!data.customerName || data.items.length === 0) {
                    showToast('Please fill all required fields! / يرجى التأكد من إدخال جميع البيانات المطلوبة!');
                    return;
                }

                currentExtractedData = data;
                document.getElementById('checkout-details').classList.remove('hidden');

                let itemsHtml = data.items.map(item => `
                    <div class="bg-slate-700 p-2 rounded mb-1">
                        <span class="text-slate-400">Product / المنتج:</span> ${item.productName}
                        <br><span class="text-slate-400">Quantity / الكمية:</span> ${item.quantity}
                    </div>
                `).join('');

                document.getElementById('extracted-data').innerHTML = `
                    <div class="bg-slate-700 p-3 rounded-lg"><span class="text-slate-400">Customer / العميل:</span> ${data.customerName}</div>
                    <div class="bg-slate-700 p-3 rounded-lg"><span class="text-slate-400">City / المدينة:</span> ${data.city}</div>
                    <div class="space-y-1 mb-2">
                        <p class="text-slate-400 font-semibold">Items / العناصر:</p>
                        ${itemsHtml}
                    </div>
                    <div class="bg-slate-700 p-3 rounded-lg"><span class="text-slate-400">Phone / رقم الجوال:</span> ${data.phone || 'Not provided / غير متاح'}</div>
                    <div class="bg-slate-700 p-3 rounded-lg"><span class="text-slate-400">Email / البريد:</span> ${data.email || 'Not provided / غير متاح'}</div>
                    <div class="bg-slate-700 p-3 rounded-lg"><span class="text-slate-400">Payment Method / طريقة الدفع:</span> ${data.paymentMethod}</div>
                `;
            }, 1000);
        }

        function confirmLead() {
            const lead = {
                id: Date.now().toString(),
                ...currentExtractedData,
                status: 'new',
                date: new Date().toISOString(),
                warehouseId: WAREHOUSE_CONTEXT.warehouseId
            };
            salesLeads.push(lead);
            localStorage.setItem('sales_leads', JSON.stringify(salesLeads));

            currentExtractedData = null;
            document.getElementById('chat-input').value = '';
            document.getElementById('checkout-details').classList.add('hidden');
            switchView('sales-pipeline');
        }

        // Sales Pipeline (WAREHOUSE SCOPED)
        function renderPipeline() {
            const statuses = ['new', 'negotiating', 'processing', 'completed'];
            const scopedLeadsAll = getScopedSalesLeads();
            const scopedInvoicesAll = getScopedSalesInvoices();
            statuses.forEach(status => {
                const container = document.getElementById('pipeline-' + status);
                const leads = scopedLeadsAll.filter(l => l.status === status);

                if (status === 'completed') {
                    // Compressed view for completed sales
                    container.innerHTML = leads.map(l => {
                        let itemsSummary = '';
                        if (l.items) {
                            itemsSummary = l.items.map(item => `${item.productName} x${item.quantity}`).join(', ');
                        } else {
                            itemsSummary = `${l.product} x${l.quantity}`;
                        }
                        // Find associated sales invoice for cancel (scoped lookup)
                        const invoice = scopedInvoicesAll.find(s => s.leadId === l.id);
                        const invoiceNum = invoice ? invoice.invoiceNumber : 'N/A';
                        const invoiceId = invoice ? invoice.id : '';
                        return `
                            <div class="bg-slate-700 p-3 rounded-lg border border-green-900 border-opacity-50 flex items-center justify-between gap-2">
                                <div class="flex-1 min-w-0">
                                    <p class="font-semibold text-sm text-green-400 truncate">${l.customerName}</p>
                                    <p class="text-xs text-slate-400 truncate">${itemsSummary}</p>
                                    <p class="text-xs text-slate-500">${invoiceNum} • ${new Date(l.date).toLocaleDateString('ar-SA')}</p>
                                </div>
                                <button onclick="cancelCompletedSale('${l.id}','${invoiceId}')"
                                    class="flex-shrink-0 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg transition-all"
                                    title="إلغاء مبيع / إرجاع المخزون">
                                    إلغاء مبيع
                                </button>
                            </div>
                        `;
                    }).join('');
                } else {
                    // Full card view for active pipeline stages with delete icon
                    container.innerHTML = leads.map(l => {
                        let itemsHtml = '';
                        if (l.items) {
                            itemsHtml = l.items.map(item => `
                                <p class="text-sm text-slate-400">
                                    ${item.productName} x${item.quantity}
                                </p>
                            `).join('');
                        } else {
                            // Backward compatibility for old leads
                            itemsHtml = `
                                <p class="text-sm text-slate-400">${l.product}</p>
                                <p class="text-sm text-slate-400">Qty / الكمية: ${l.quantity}</p>
                            `;
                        }
                        return `
                            <div class="kanban-card bg-slate-700 p-4 rounded-lg relative">
                                <!-- Delete icon trigger - top left to avoid overlapping info icon -->
                                <button onclick="deletePipelineCard('${l.id}','${status}')"
                                    class="absolute top-2 left-2 p-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-600 rounded-lg transition-all"
                                    title="Delete Card / حذف البطاقة">
                                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                                    </svg>
                                </button>
                                <!-- Info shortcut icon - keep top right -->
                                <button onclick="openCardDetails('${l.id}')" class="absolute top-2 right-2 p-1 text-slate-400 hover:text-white transition-all">
                                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                    </svg>
                                </button>
                                <p class="font-semibold mt-6">${l.customerName}</p>
                                ${itemsHtml}
                                ${l.city ? `<p class="text-sm text-slate-400">City / المدينة: ${l.city}</p>` : ''}
                                ${l.phone ? `<p class="text-sm text-slate-400">Phone / رقم: ${l.phone}</p>` : ''}
                                ${l.paymentMethod ? `<p class="text-sm text-slate-400">Payment / طريقة الدفع: ${l.paymentMethod}</p>` : ''}
                                <div class="mt-3 flex gap-2">
                                    ${status !== 'new' ? `<button onclick="moveLead('${l.id}', '${statuses[statuses.indexOf(status) - 1]}')" class="text-xs px-2 py-1 bg-slate-600 rounded">← Back / السابق</button>` : ''}
                                    ${status !== 'completed' ? `<button onclick="moveLead('${l.id}', '${statuses[statuses.indexOf(status) + 1]}')" class="text-xs px-2 py-1 bg-blue-600 rounded">Next / التالي →</button>` : ''}
                                </div>
                            </div>
                        `;
                    }).join('');
                }
            });
        }

        // Delete pipeline card from active stages (New, Negotiating, Processing)
        function deletePipelineCard(leadId, status) {
            if (status === 'completed') return;
            if (confirm('Are you sure you want to delete this lead card? / هل أنت متأكد من حذف بطاقة العميل؟')) {
                salesLeads = salesLeads.filter(l => l.id !== leadId);
                localStorage.setItem('sales_leads', JSON.stringify(salesLeads));
                renderPipeline();
                showToast('Lead card deleted successfully! / تم حذف بطاقة العميل بنجاح!');
            }
        }

        // Cancel completed sale - full rollback: inventory, ledger, sales logs (WAREHOUSE AWARE)
        function cancelCompletedSale(leadId, invoiceId) {
            if (!confirm('Confirm: Cancel this completed sale & return products to inventory?\nتأكيد إلغاء المبيعات وإرجاع المنتجات للمخزون؟')) {
                return;
            }

            const lead = salesLeads.find(l => l.id === leadId);
            const invoice = salesInvoices.find(s => s.id === invoiceId);
            if (!invoice) {
                showToast('Invoice not found for cancellation! / لم يتم العثور على الفاتورة للإلغاء!');
                return;
            }

            const cancelDate = new Date().toISOString();
            const whId = (invoice.warehouseId != null) ? invoice.warehouseId : CWID;

            // Step 1: Restore inventory quantities for each item (WAREHOUSE AWARE)
            const items = invoice.items || [{
                productId: invoice.productId,
                productName: invoice.productName,
                quantity: invoice.quantity,
                retailPrice: invoice.retailPrice
            }];

            items.forEach(item => {
                const invItem = (item.productId != null) ? findInventoryItem(item.productId) : null;
                if (invItem) {
                    invItem.quantity += (item.quantity || 0);
                }
            });
            localStorage.setItem('inventory', JSON.stringify(inventory));

            // Step 2: Append reversal entry to Material Movement Ledger
            items.forEach(item => {
                const transaction = {
                    id: Date.now().toString() + '-' + item.productId + '-cancel',
                    invoiceNum: invoice.invoiceNumber,
                    supplierId: null,
                    supplier: 'N/A',
                    customer: invoice.customerName,
                    productId: item.productId,
                    productName: item.productName,
                    date: cancelDate,
                    type: 'sale-cancellation',
                    typeLabel: 'إلغاء مبيع / مرتجع مبيعات',
                    transactionCategory: 'return',
                    quantity: item.quantity,
                    unitPrice: item.retailPrice,
                    totalCost: (item.retailPrice || 0) * (item.quantity || 0),
                    warehouseId: whId
                };
                materialMovementLedger.push(transaction);
            });
            localStorage.setItem('material_movement_ledger', JSON.stringify(materialMovementLedger));

            // Step 3: Reverse cash balance if it was a cash/Sham Cash payment
            if (invoice.paymentMethod === 'كاش' || invoice.paymentMethod === 'شام كاش') {
                cashBalance -= (invoice.total || 0);
                persistCashBalance();
            }

            // Step 4: Remove from sales_invoices (reversal entry in sales logs)
            salesInvoices = salesInvoices.filter(s => s.id !== invoiceId);
            localStorage.setItem('sales_invoices', JSON.stringify(salesInvoices));

            // Step 5: Remove the completed lead card from pipeline
            salesLeads = salesLeads.filter(l => l.id !== leadId);
            localStorage.setItem('sales_leads', JSON.stringify(salesLeads));

            // Refresh views
            renderPipeline();
            renderSalesInvoices();
            renderMaterialLedger();
            if (window.renderAnalytics) renderAnalytics();
            if (window.renderInventoryKPIs) renderInventoryKPIs();
            if (window.refreshTreasuryDisplays) refreshTreasuryDisplays();

            showToast('Sale cancelled & inventory restored! / تم إلغاء المبيعات وإرجاع المخزون!');
        }

        function openCardDetails(leadId) {
            const lead = salesLeads.find(l => l.id === leadId);
            const modal = document.getElementById('card-details-modal');
            const content = document.getElementById('card-details-content');

            let itemsHtml = '';
            if (lead.items) {
                itemsHtml = lead.items.map(item => `
                    <div class="bg-slate-700 p-2 rounded">
                        <p><span class="text-slate-400">Product / المنتج:</span> ${item.productName}</p>
                        <p><span class="text-slate-400">Quantity / الكمية:</span> ${item.quantity}</p>
                    </div>
                `).join('');
            } else {
                itemsHtml = `
                    <div class="bg-slate-700 p-2 rounded">
                        <p><span class="text-slate-400">Product / المنتج:</span> ${lead.product}</p>
                        <p><span class="text-slate-400">Quantity / الكمية:</span> ${lead.quantity}</p>
                    </div>
                `;
            }

            content.innerHTML = `
                <div class="space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <div class="bg-slate-700 p-3 rounded">
                            <p class="text-slate-400 text-sm">Customer Name / اسم العميل</p>
                            <p class="font-semibold">${lead.customerName}</p>
                        </div>
                        <div class="bg-slate-700 p-3 rounded">
                            <p class="text-slate-400 text-sm">City / المدينة</p>
                            <p class="font-semibold">${lead.city || 'Not provided'}</p>
                        </div>
                        <div class="bg-slate-700 p-3 rounded">
                            <p class="text-slate-400 text-sm">Phone / رقم الهاتف</p>
                            <p class="font-semibold">${lead.phone || 'Not provided'}</p>
                        </div>
                        <div class="bg-slate-700 p-3 rounded">
                            <p class="text-slate-400 text-sm">Payment Method / طريقة الدفع</p>
                            <p class="font-semibold">${lead.paymentMethod || 'Not provided'}</p>
                        </div>
                    </div>
                    <div>
                        <p class="text-slate-400 text-sm mb-2">Ordered Products / المنتجات المطلوبة</p>
                        <div class="space-y-2">${itemsHtml}</div>
                    </div>
                </div>
            `;

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeCardDetailsModal() {
            const modal = document.getElementById('card-details-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        function renderSalesInvoices() {
            const tbody = document.getElementById('sales-invoices-table');
            const scoped = getScopedSalesInvoices();
            tbody.innerHTML = scoped.map(s => {
                let productNameDisplay = '';
                if (s.items) {
                    productNameDisplay = s.items.map(i => i.productName).join(', ');
                } else {
                    productNameDisplay = s.productName;
                }
                return `
                    <tr class="border-t border-slate-700">
                        <td class="px-4 py-2">${s.invoiceNumber}</td>
                        <td class="px-4 py-2">${s.customerName}</td>
                        <td class="px-4 py-2">${productNameDisplay}</td>
                        <td class="px-4 py-2">${s.totalQuantity || s.quantity}</td>
                        <td class="px-4 py-2">${s.total} ${SYSTEM_CURRENCY_DISPLAY}</td>
                        <td class="px-4 py-2 flex gap-1">
                            <button onclick="openItemizedSalesDetails('${s.id}')" class="px-3 py-1 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm transition-all">تفاصيل الفاتورة كاملة</button>
                            <button onclick="deleteSalesInvoice('${s.id}')" class="px-3 py-1 bg-orange-600 hover:bg-orange-700 rounded-lg text-sm transition-all">حذف كبضاعة مرجعة</button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function deleteSalesInvoice(id) {
            if (confirm('Are you sure? / هل أنت متأكد من حذف الفاتورة كبضاعة مرجعة؟')) {
                const invoice = salesInvoices.find(s => s.id === id);
                if (invoice) {
                    const whId = (invoice.warehouseId != null) ? invoice.warehouseId : CWID;
                    // Restore inventory (WAREHOUSE AWARE)
                    if (invoice.items) {
                        invoice.items.forEach(item => {
                            const invItem = (item.productId != null) ? findInventoryItem(item.productId) : null;
                            if (invItem) {
                                invItem.quantity += item.quantity;
                            }

                            // Add transaction to material ledger for each returned item
                            const product = getScopedMaterials().find(m => String(m.id) === String(item.productId));
                            if (product || item.productName) {
                                const transaction = {
                                    id: Date.now().toString() + '-' + item.productId + '-return',
                                    invoiceNum: invoice.invoiceNumber,
                                    supplierId: null,
                                    supplier: 'N/A',
                                    customer: invoice.customerName,
                                    productId: item.productId,
                                    productName: item.productName,
                                    date: new Date().toISOString(),
                                    type: 'return',
                                    typeLabel: 'بضاعة مرجعة / إلغاء مبيع',
                                    transactionCategory: 'return',
                                    quantity: item.quantity,
                                    unitPrice: item.retailPrice,
                                    totalCost: item.retailPrice * item.quantity,
                                    warehouseId: whId
                                };
                                materialMovementLedger.push(transaction);
                            }
                        });
                    } else {
                        const invItem = (invoice.productId != null) ? findInventoryItem(invoice.productId) : null;
                        if (invItem) {
                            invItem.quantity += invoice.quantity;
                        }

                        // Add transaction to material ledger for the returned item
                        const transaction = {
                            id: Date.now().toString() + '-return',
                            invoiceNum: invoice.invoiceNumber,
                            supplierId: null,
                            supplier: 'N/A',
                            customer: invoice.customerName,
                            productId: invoice.productId,
                            productName: invoice.productName,
                            date: new Date().toISOString(),
                            type: 'return',
                            typeLabel: 'بضاعة مرجعة / إلغاء مبيع',
                            transactionCategory: 'return',
                            quantity: invoice.quantity,
                            unitPrice: invoice.retailPrice,
                            totalCost: invoice.total,
                            warehouseId: whId
                        };
                        materialMovementLedger.push(transaction);
                    }

                    localStorage.setItem('inventory', JSON.stringify(inventory));
                    localStorage.setItem('material_movement_ledger', JSON.stringify(materialMovementLedger));

                    // Reverse cash balance if it was a cash payment
                    if (invoice.paymentMethod === 'كاش' || invoice.paymentMethod === 'شام كاش') {
                        cashBalance -= invoice.total;
                        persistCashBalance();
                    }
                }
                salesInvoices = salesInvoices.filter(s => s.id !== id);
                localStorage.setItem('sales_invoices', JSON.stringify(salesInvoices));
                renderPipeline();
                renderSalesInvoices();
                renderMaterialLedger();
                if (window.renderAnalytics) renderAnalytics();
                if (window.renderInventoryKPIs) renderInventoryKPIs();
                if (window.refreshTreasuryDisplays) refreshTreasuryDisplays();
            }
        }

        function moveLead(leadId, newStatus) {
            const lead = salesLeads.find(l => l.id === leadId);
            lead.status = newStatus;
            localStorage.setItem('sales_leads', JSON.stringify(salesLeads));
            renderPipeline();

            if (newStatus === 'completed') {
                createSalesInvoice(lead);
            }
        }

        function createSalesInvoice(lead) {
            // ============================================================
            // UPSERT LOGIC: Prevent duplicates + support edit-on-resave
            // If lead.id already has an invoice, UPDATE in-place (no dupes)
            // Otherwise INSERT a brand-new invoice record
            // WAREHOUSE AWARE - all inventory lookups use findInventoryItem
            // ============================================================
            const existingIdx = salesInvoices.findIndex(s => s.leadId === lead.id);
            const existingInvoice = existingIdx !== -1 ? salesInvoices[existingIdx] : null;
            const whId = (existingInvoice && existingInvoice.warehouseId != null) ? existingInvoice.warehouseId : WAREHOUSE_CONTEXT.warehouseId;

            // -------- Step 1: Inventory validation for NEW item quantities (WAREHOUSE SCOPED) --------
            let allValid = true;
            let insufficientProduct = null;
            let invoiceItems = [];
            let totalQuantity = 0;
            let totalAmount = 0;
            let totalProfit = 0;
            let currency = '';

            const items = lead.items || [{
                productName: lead.product,
                quantity: parseInt(lead.quantity)
            }];

            const scopedMat = getScopedMaterials();
            for (const item of items) {
                const product = scopedMat.find(m => (item.productId && String(m.id) === String(item.productId)) || m.name === item.productName);
                if (!product) {
                    showToast('Product not found! / المنتج غير موجود في قائمة المواد!');
                    return;
                }

                const invItem = findInventoryItem(product.id);
                const quantity = parseInt(item.quantity);

                // For UPDATE path: add OLD quantity back to available stock
                let availableQty = invItem ? invItem.quantity : 0;
                if (!availableQty || availableQty < quantity) {
                    allValid = false;
                    insufficientProduct = product.name;
                    break;
                }

                const invItemData = {
                    productId: product.id,
                    productName: product.name,
                    productCode: product.code,
                    quantity: quantity,
                    capitalPrice: invItem.capitalPrice,
                    retailPrice: invItem.retailPrice
                };
                invoiceItems.push(invItemData);
                totalQuantity += quantity;
                totalAmount += invItem.retailPrice * quantity;
                totalProfit += (invItem.retailPrice - invItem.capitalPrice) * quantity;
                currency = SYSTEM_CURRENCY_CODE;
            }

            if (!allValid) {
                showToast(`عذراً، المخزون غير كافٍ مادة: ${insufficientProduct}`);
                return;
            }

            // -------- Step 2 (UPDATE path ONLY): Fully REVERT prior invoice impacts (WAREHOUSE AWARE) --------
            if (existingInvoice) {
                const oldItems = existingInvoice.items ? existingInvoice.items : [{
                    productId: existingInvoice.productId,
                    productName: existingInvoice.productName,
                    quantity: parseInt(existingInvoice.quantity),
                    retailPrice: existingInvoice.retailPrice
                }];
                const oldCancelDate = new Date().toISOString();

                // 2a: Restore inventory quantities for each old item (WAREHOUSE AWARE)
                oldItems.forEach(oldItem => {
                    const invItem = (oldItem.productId != null) ? findInventoryItem(oldItem.productId) : null;
                    if (invItem) invItem.quantity += (parseInt(oldItem.quantity) || 0);
                });

                // 2b: Append reversal entries to Material Movement Ledger for each old item
                oldItems.forEach(oldItem => {
                    const qty = parseInt(oldItem.quantity) || 0;
                    const rp = parseFloat(oldItem.retailPrice) || 0;
                    const reversal = {
                        id: Date.now().toString() + '-' + (oldItem.productId || oldItem.productName) + '-sale-reversal',
                        invoiceNum: existingInvoice.invoiceNumber,
                        supplierId: null,
                        supplier: 'N/A',
                        customer: existingInvoice.customerName,
                        productId: oldItem.productId || null,
                        productName: oldItem.productName,
                        date: oldCancelDate,
                        type: 'sale-cancellation',
                        typeLabel: 'إلغاء مبيع / تعديل فاتورة مبيعات (عكسي)',
                        transactionCategory: 'return',
                        quantity: qty,
                        unitPrice: rp,
                        totalCost: rp * qty,
                        warehouseId: whId
                    };
                    materialMovementLedger.push(reversal);
                });

                // 2c: Reverse prior cash balance impact if applicable
                if (existingInvoice.paymentMethod === 'كاش' || existingInvoice.paymentMethod === 'شام كاش') {
                    cashBalance -= (parseFloat(existingInvoice.total) || 0);
                }
            }

            // -------- Step 3: Deduct inventory for NEW (post-edit) quantities (WAREHOUSE AWARE) --------
            for (const item of invoiceItems) {
                const invItem = findInventoryItem(item.productId);
                if (invItem) invItem.quantity -= item.quantity;
            }
            localStorage.setItem('inventory', JSON.stringify(inventory));

            // -------- Step 4: Build invoice object (preserve id/invNumber/date on UPDATE) --------
            const invoice = existingInvoice ? {
                ...existingInvoice,
                items: invoiceItems,
                customerName: lead.customerName,
                city: lead.city,
                phone: lead.phone,
                email: lead.email,
                paymentMethod: lead.paymentMethod,
                totalQuantity,
                total: totalAmount,
                profit: totalProfit,
                currency: currency,
                warehouseId: whId,
                lastUpdatedAt: new Date().toISOString()
            } : {
                id: Date.now().toString(),
                leadId: lead.id,
                invoiceNumber: 'INV-' + Date.now(),
                customerName: lead.customerName,
                city: lead.city,
                phone: lead.phone,
                email: lead.email,
                paymentMethod: lead.paymentMethod,
                items: invoiceItems,
                totalQuantity,
                total: totalAmount,
                profit: totalProfit,
                currency: currency,
                date: new Date().toISOString(),
                warehouseId: WAREHOUSE_CONTEXT.warehouseId
            };

            // -------- Step 5: UPSERT into salesInvoices (source-of-truth for History table) --------
            if (existingIdx !== -1) {
                salesInvoices[existingIdx] = invoice;
            } else {
                salesInvoices.push(invoice);
            }
            localStorage.setItem('sales_invoices', JSON.stringify(salesInvoices));

            // -------- Step 6: New sale ledger entries (for BOTH insert + update paths) --------
            invoice.items.forEach(item => {
                const ledgerTransaction = {
                    id: Date.now().toString() + '-' + item.productId + '-sale',
                    invoiceNum: invoice.invoiceNumber,
                    supplierId: null,
                    supplier: 'N/A',
                    customer: invoice.customerName,
                    productId: item.productId,
                    productName: item.productName,
                    date: invoice.date,
                    type: 'sale',
                    typeLabel: 'عملية مبيع',
                    transactionCategory: 'sale',
                    quantity: -item.quantity,
                    unitPrice: item.retailPrice,
                    totalCost: -(item.retailPrice * item.quantity),
                    warehouseId: whId
                };
                materialMovementLedger.push(ledgerTransaction);
            });
            localStorage.setItem('material_movement_ledger', JSON.stringify(materialMovementLedger));

            // -------- Step 7: Apply NEW cash balance impact --------
            if (invoice.paymentMethod === 'كاش' || invoice.paymentMethod === 'شام كاش') {
                cashBalance += invoice.total;
                persistCashBalance();
            }

            // ============================================================
            // ROOT-CAUSE FIX: LIVE RE-RENDER OF COMPLETED SALES HISTORY
            // ============================================================
            // The table `sales-invoices-table` (سجل فواتير المبيعات المكتملة)
            // NEVER refreshed here before — now it renders instantly without page reload.
            renderSalesInvoices();
            renderPipeline();
            renderMaterialLedger();
            if (window.renderInventoryKPIs) renderInventoryKPIs();
            if (window.renderAnalytics) renderAnalytics();
            if (window.refreshTreasuryDisplays) refreshTreasuryDisplays();

            showInvoiceModal(invoice);
        }

        function showInvoiceModal(invoice) {
            let barcode = '';
            for (let i = 0; i < 50; i++) {
                const width = Math.random() > 0.5 ? 2 : 4;
                barcode += `<div class="barcode-line" style="width:${width}px;background:${i % 2 === 0 ? 'black' : 'white'}"></div>`;
            }

            // Create QR code placeholder grid
            let qrCodePlaceholder = '';
            const qrSize = 25;
            for (let row = 0; row < qrSize; row++) {
                let rowHtml = '<div class="flex">';
                for (let col = 0; col < qrSize; col++) {
                    const isPositionPattern =
                        (row < 7 && col < 7) ||
                        (row < 7 && col >= qrSize - 7) ||
                        (row >= qrSize - 7 && col < 7);
                    const isRandom = Math.random() > 0.5;
                    rowHtml += `<div class="w-2 h-2 ${(isPositionPattern || isRandom) ? 'bg-black' : 'bg-white'}"></div>`;
                }
                rowHtml += '</div>';
                qrCodePlaceholder += rowHtml;
            }

            let itemsHtml = '';
            if (invoice.items) {
                itemsHtml = invoice.items.map(item => `
                    <div class="col-span-2 flex justify-between">
                        <span>${item.productName}</span>
                        <span>x${item.quantity} @ ${item.retailPrice} ${SYSTEM_CURRENCY_DISPLAY}</span>
                    </div>
                `).join('');
            } else {
                itemsHtml = `
                    <div><span class="text-slate-400">Product / المنتج:</span> ${invoice.productName}</div>
                    <div><span class="text-slate-400">Quantity / الكمية:</span> ${invoice.quantity}</div>
                    <div><span class="text-slate-400">Unit Price / سعر الوحدة:</span> ${invoice.retailPrice} ${SYSTEM_CURRENCY_DISPLAY}</div>
                `;
            }

            document.getElementById('invoice-content').innerHTML = `
                <div class="text-center mb-6">
                    <div class="flex justify-center mb-4">${barcode}</div>
                    <p class="text-sm text-slate-400">${invoice.invoiceNumber}</p>
                </div>
                <div class="grid grid-cols-2 gap-4 text-sm mb-4">
                    <div><span class="text-slate-400">Date / التاريخ:</span> ${new Date(invoice.date).toLocaleDateString('ar-SA')}</div>
                    <div><span class="text-slate-400">Customer / العميل:</span> ${invoice.customerName}</div>
                    <div><span class="text-slate-400">City / المدينة:</span> ${invoice.city}</div>
                    <div><span class="text-slate-400">Phone / رقم الجوال:</span> ${invoice.phone || 'N/A'}</div>
                    ${itemsHtml}
                    <div><span class="text-slate-400">Payment / طريقة الدفع:</span> ${invoice.paymentMethod}</div>
                    <div class="text-lg font-bold text-green-400 col-span-2"><span class="text-slate-400">Total / الإجمالي:</span> ${invoice.total} ${SYSTEM_CURRENCY_DISPLAY}</div>
                </div>
                <div class="flex flex-col items-center mt-6 pt-4 border-t border-slate-700">
                    <div class="border-4 border-black p-2 bg-white">
                        ${qrCodePlaceholder}
                    </div>
                    <p class="text-sm text-slate-400 mt-2 text-center">رمز كيو آر - شام كاش</p>
                    <p class="text-sm text-slate-400 text-center">امسح هنا للدفع المباشر عبر حساب شام كاش المعتمد</p>
                </div>
            `;
            document.getElementById('invoice-modal').classList.remove('hidden');
            document.getElementById('invoice-modal').classList.add('flex');
        }

        function closeInvoiceModal() {
            document.getElementById('invoice-modal').classList.add('hidden');
            document.getElementById('invoice-modal').classList.remove('flex');
        }

        function printInvoice() {
            window.print();
        }

        // ============ TREASURY CALCULATION HELPERS (WAREHOUSE SCOPED) ============
        // Total Sales Revenue = SUM(this warehouse sales invoices totals)
        function computeTotalSalesRevenue() {
            const scoped = getScopedSalesInvoices();
            return scoped.reduce((sum, inv) => sum + (parseFloat(inv.total) || 0), 0);
        }

        // Net Cash Fund Accumulation = Receipts - Payments (this warehouse only)
        function computeNetCashFundAccumulation() {
            const scoped = getScopedCashTx();
            return scoped.reduce((sum, trx) => {
                if (trx.transactionType === 'receipt') return sum + (parseFloat(trx.amount) || 0);
                if (trx.transactionType === 'payment') return sum - (parseFloat(trx.amount) || 0);
                return sum;
            }, 0);
        }

        // Total Treasury Fund (صندوق المال) = Sales Revenue + Net Cash Fund
        function computeTreasuryFund() {
            return computeTotalSalesRevenue() + computeNetCashFundAccumulation();
        }

        // Render the 4 treasury-level fields (WAREHOUSE SCOPED)
        function refreshTreasuryDisplays() {
            const treasury = computeTreasuryFund();
            const tfEl = document.getElementById('treasury-fund');
            if (tfEl) tfEl.textContent = treasury.toFixed(2);
            const runningEl = document.getElementById('cash-fund-running-balance');
            if (runningEl) runningEl.textContent = treasury.toFixed(2);

            const scopedTx = getScopedCashTx();
            const sumReceipts = scopedTx.reduce((s, t) =>
                t.transactionType === 'receipt' ? s + (parseFloat(t.amount) || 0) : s, 0);
            const sumPayments = scopedTx.reduce((s, t) =>
                t.transactionType === 'payment' ? s + (parseFloat(t.amount) || 0) : s, 0);

            const srEl = document.getElementById('sum-receipts');
            if (srEl) srEl.textContent = sumReceipts.toFixed(2);
            const spEl = document.getElementById('sum-payments');
            if (spEl) spEl.textContent = sumPayments.toFixed(2);
        }

        // ============ CASH FUND FORM INTERACTION ============
        function toggleCashFundSupplierField() {
            const typeSel = document.getElementById('cash-fund-transaction-type');
            const supplierSel = document.getElementById('cash-fund-supplier');
            const reqStar = document.getElementById('supplier-required-star');
            if (!typeSel) return;
            if (typeSel.value === 'payment') {
                supplierSel.disabled = false;
                if (reqStar) reqStar.innerHTML = '<span class="text-red-400 font-bold"> * مطلوب</span>';
                supplierSel.classList.add('ring-1', 'ring-red-500');
            } else {
                supplierSel.disabled = true;
                supplierSel.value = '';
                if (reqStar) reqStar.textContent = '(للمدفوعات فقط)';
                supplierSel.classList.remove('ring-1', 'ring-red-500');
            }
        }

        function populateCashFundSuppliers() {
            const sel = document.getElementById('cash-fund-supplier');
            if (!sel) return;
            sel.innerHTML = '<option value="">Select Supplier / اختر المورد</option>';
            const scopedSup = getScopedSuppliers();
            scopedSup.forEach(s => {
                const scopedDebt = calcSupplierScopedDebt(s.id);
                const debt = parseFloat(scopedDebt || 0).toFixed(2);
                const opt = document.createElement('option');
                opt.value = s.id;
                opt.textContent = `${s.name}  |  الدين لهذا المستودع: ${debt}`;
                sel.appendChild(opt);
            });
        }

        // ============ ATOMIC FINANCIAL BOOKKEEPING BRANCH ============
        function recordFinancialTransaction() {
            const typeSel = document.getElementById('cash-fund-transaction-type');
            const amtInput = document.getElementById('cash-fund-amount');
            const supplierSel = document.getElementById('cash-fund-supplier');
            const notesInput = document.getElementById('cash-fund-notes');

            const transactionType = typeSel.value;
            const amount = parseFloat(amtInput.value);
            const supplierId = supplierSel.value;
            const notes = (notesInput.value || '').trim();

            // -------- Validations --------
            if (!transactionType) {
                showToast('الرجاء اختيار نوع المعاملة المالية / Select transaction type!', 'error');
                return;
            }
            if (!amount || amount <= 0 || isNaN(amount)) {
                showToast('الرجاء إدخال مبلغ صحيح أكبر من الصفر / Enter a valid amount!', 'error');
                return;
            }

            const dateIso = new Date().toISOString();
            let transaction = {
                id: 'TRX-' + Date.now().toString() + '-' + Math.floor(Math.random() * 10000),
                transactionType: transactionType,
                amount: amount,
                supplierId: null,
                supplierName: 'N/A',
                date: dateIso,
                notes: notes || '-',
                treasurySnapshotBefore: null,
                treasurySnapshotAfter: null,
                warehouseId: CWID
            };

            // ====== BRANCH A: RECEIPTS / مقبوضات ======
            if (transactionType === 'receipt') {
                transaction.typeLabelAr = 'مقبوضات';
                transaction.typeLabelEn = 'Collections / Receipts';
                transaction.treasurySnapshotBefore = computeTreasuryFund();

                // Push transaction log (no supplier impact)
                cashFundTransactions.push(transaction);

                // Compute after and update snapshot
                transaction.treasurySnapshotAfter = computeTreasuryFund();
                localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));

                showToast(`+${amount.toFixed(2)} تم إضافة مقبوضات إلى صندوق المال!`, 'success');
            }

            // ====== BRANCH B: PAYMENTS / مدفوعات  ======
            else if (transactionType === 'payment') {
                // Guard clause: supplier required
                if (!supplierId) {
                    showToast('مدفوعات المورد مطلوبة / Supplier selection is required for payments!', 'error');
                    return;
                }
                const supplier = suppliers.find(s => s.id === supplierId);
                if (!supplier) {
                    showToast('المورد غير موجود / Supplier not found!', 'error');
                    return;
                }
                // Guard clause: treasury check
                const currentTreasury = computeTreasuryFund();
                if (amount > currentTreasury) {
                    showToast(`لا توجد سيولة كافية في صندوق المال! المطلوب: ${amount.toFixed(2)} | المتاح: ${currentTreasury.toFixed(2)}`, 'error');
                    return;
                }

                transaction.supplierId = supplierId;
                transaction.supplierName = supplier.name;
                transaction.typeLabelAr = 'مدفوعات';
                transaction.typeLabelEn = 'Disbursements / Supplier Payment';
                transaction.treasurySnapshotBefore = currentTreasury;
                transaction.supplierDebtBefore = calcSupplierScopedDebt(supplierId);

                // Atomic debit - reduce treasury (by adding negative transaction)
                cashFundTransactions.push(transaction);

                // Atomic liability reduction - decrease supplier debt
                // (legacy global field also updated for compatibility; scoped calc reads from deferred purchases - cash txs)
                supplier.debt = Math.max(0, (parseFloat(supplier.debt || 0) - amount));
                transaction.supplierDebtAfter = calcSupplierScopedDebt(supplierId);
                localStorage.setItem('crm_suppliers', JSON.stringify(suppliers));

                transaction.treasurySnapshotAfter = computeTreasuryFund();
                localStorage.setItem('cash_fund_transactions', JSON.stringify(cashFundTransactions));

                showToast(`-${amount.toFixed(2)} تمت مصادقة مدفوعات المورد "${supplier.name}"!`, 'success');
            }

            // -------- Reset the form --------
            typeSel.value = '';
            amtInput.value = '';
            supplierSel.value = '';
            notesInput.value = '';
            toggleCashFundSupplierField();

            // -------- Refresh views --------
            refreshTreasuryDisplays();
            renderCashFundHistory();
            renderSuppliers();
            renderAnalytics();
        }

        // Backward compatibility: preserve old function name
        function recordSupplierPayment() {
            // Legacy function - if called directly, default to payment branch
            const typeSel = document.getElementById('cash-fund-transaction-type');
            if (typeSel && !typeSel.value) typeSel.value = 'payment';
            recordFinancialTransaction();
        }

        // ============ CASH FUND HISTORY RENDERING ============
        function renderCashFundHistory() {
            const tbody = document.getElementById('cash-fund-history-table');
            const tfoot = document.getElementById('cash-fund-history-footer');
            if (!tbody) return;

            const sorted = [...cashFundTransactions].sort((a, b) => new Date(b.date) - new Date(a.date));

            if (sorted.length === 0) {
                tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-10 text-center text-slate-400">لا توجد معاملات مسجلة بعد. / No transactions recorded yet.</td></tr>`;
            } else {
                tbody.innerHTML = sorted.map(t => {
                    const isReceipt = t.transactionType === 'receipt';
                    const typeBadge = isReceipt
                        ? `<span class="inline-block px-2 py-1 bg-green-900 bg-opacity-40 text-green-400 rounded-lg border border-green-700 border-opacity-50 text-xs font-semibold">مقبوضات ⬆ RECEIPT</span>`
                        : `<span class="inline-block px-2 py-1 bg-red-900 bg-opacity-40 text-red-400 rounded-lg border border-red-700 border-opacity-50 text-xs font-semibold">مدفوعات ⬇ PAYMENT</span>`;
                    const amountClass = isReceipt ? 'text-green-400 font-black' : 'text-red-400 font-black';
                    const amountSign = isReceipt ? '+' : '-';
                    const dtDate = new Date(t.date);
                    const dtStr = dtDate.toLocaleDateString('ar-SA') + ' ' + dtDate.toLocaleTimeString('ar-SA', { hour12: false });
                    return `
                        <tr class="border-t border-slate-700 hover:bg-slate-700 hover:bg-opacity-30 transition-all">
                            <td class="px-4 py-3 font-mono text-xs text-slate-500">${t.id.split('-').slice(1).join('-')}</td>
                            <td class="px-4 py-3">${typeBadge}</td>
                            <td class="px-4 py-3 ${amountClass}">${amountSign} ${parseFloat(t.amount).toFixed(2)}</td>
                            <td class="px-4 py-3 text-slate-300">${t.supplierName || 'N/A'}</td>
                            <td class="px-4 py-3 text-slate-400 text-xs">${dtStr}</td>
                            <td class="px-4 py-3 text-slate-400 text-xs max-w-[180px] truncate" title="${t.notes || ''}">${t.notes || '-'}</td>
                            <td class="px-4 py-3">
                                <button onclick='openCashTransactionModal(${JSON.stringify(t.id)})'
                                    class="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition-all">
                                    تفاصيل المعاملة
                                </button>
                            </td>
                        </tr>
                    `;
                }).join('');
            }

            if (tfoot) {
                const sumR = cashFundTransactions.reduce((s, t) =>
                    t.transactionType === 'receipt' ? s + (parseFloat(t.amount) || 0) : s, 0);
                const sumP = cashFundTransactions.reduce((s, t) =>
                    t.transactionType === 'payment' ? s + (parseFloat(t.amount) || 0) : s, 0);
                const net = sumR - sumP;
                tfoot.innerHTML = `
                    <tr>
                        <td colspan="2" class="px-4 py-3 text-right font-semibold text-slate-300">إجمالي المقبوضات / Total Receipts</td>
                        <td class="px-4 py-3 font-bold text-green-400">+${sumR.toFixed(2)}</td>
                        <td colspan="2" class="px-4 py-3 text-right font-semibold text-slate-300">إجمالي المدفوعات / Total Payments</td>
                        <td class="px-4 py-3 font-bold text-red-400">−${sumP.toFixed(2)}</td>
                        <td></td>
                    </tr>
                    <tr class="border-t-2 border-slate-600">
                        <td colspan="5" class="px-4 py-3 text-right text-lg font-bold text-slate-200">صافي رصيد سجل الصندوق / Net Cash Fund Ledger</td>
                        <td class="px-4 py-3 text-2xl font-black text-amber-400">${net.toFixed(2)}</td>
                        <td></td>
                    </tr>
                `;
            }
        }

        // ============ CASH TRANSACTION DETAILS MODAL ============
        function openCashTransactionModal(trxId) {
            const trx = cashFundTransactions.find(t => t.id === trxId);
            if (!trx) return;

            const modal = document.getElementById('cash-transaction-modal');
            const content = document.getElementById('cash-transaction-modal-content');

            const isReceipt = trx.transactionType === 'receipt';
            const typeBadge = isReceipt
                ? `<span class="inline-block px-3 py-1.5 bg-green-900 bg-opacity-60 text-green-400 rounded-lg border border-green-700 font-bold">مقبوضات / RECEIPT (Incoming)</span>`
                : `<span class="inline-block px-3 py-1.5 bg-red-900 bg-opacity-60 text-red-400 rounded-lg border border-red-700 font-bold">مدفوعات / PAYMENT (Outgoing)</span>`;
            const amountClass = isReceipt ? 'text-green-400' : 'text-red-400';
            const amountSign = isReceipt ? '+' : '-';
            const dtDate = new Date(trx.date);
            const dtStr = dtDate.toLocaleDateString('ar-SA') + ' - ' + dtDate.toLocaleTimeString('ar-SA', { hour12: false });

            const auditRows = [
                { label: 'Transaction ID', value: `<span class="font-mono">${trx.id}</span>`, color: 'text-slate-300' },
                { label: 'Transaction Type / نوع العملية', value: typeBadge, color: 'text-slate-100' },
                { label: 'Amount / المبلغ', value: `<span class="${amountClass} text-3xl font-black">${amountSign} ${parseFloat(trx.amount).toFixed(2)}</span>`, color: '' },
                { label: 'Supplier / المورد', value: trx.supplierName || '<span class="text-slate-500">N/A غير مطبق</span>', color: 'text-slate-200' },
                { label: 'Date & Time / التاريخ والوقت', value: dtStr, color: 'text-slate-300' },
                { label: 'Notes / ملاحظات', value: trx.notes || '<span class="text-slate-500">-</span>', color: 'text-slate-300' }
            ];
            if (trx.treasurySnapshotBefore !== null && trx.treasurySnapshotBefore !== undefined) {
                auditRows.push({
                    label: 'Treasury BEFORE / صندوق المال قبل المعاملة',
                    value: `<span class="text-slate-400">${parseFloat(trx.treasurySnapshotBefore).toFixed(2)}</span>`,
                    color: ''
                });
            }
            if (trx.treasurySnapshotAfter !== null && trx.treasurySnapshotAfter !== undefined) {
                auditRows.push({
                    label: 'Treasury AFTER / صندوق المال بعد المعاملة',
                    value: `<span class="text-amber-400 font-black text-xl">${parseFloat(trx.treasurySnapshotAfter).toFixed(2)}</span>`,
                    color: ''
                });
            }
            if (trx.supplierDebtBefore !== undefined) {
                auditRows.push({
                    label: 'Supplier Debt BEFORE / دين المورد قبل الدفع',
                    value: `<span class="text-red-300">${parseFloat(trx.supplierDebtBefore).toFixed(2)}</span>`,
                    color: ''
                });
            }
            if (trx.supplierDebtAfter !== undefined) {
                auditRows.push({
                    label: 'Supplier Debt AFTER / دين المورد بعد الدفع',
                    value: `<span class="text-green-300 font-bold">${parseFloat(trx.supplierDebtAfter).toFixed(2)}</span>`,
                    color: ''
                });
            }

            content.innerHTML = `
                <div class="space-y-2">
                    ${auditRows.map(r => `
                        <div class="flex items-center justify-between gap-4 bg-slate-700 bg-opacity-50 rounded-lg p-3 border border-slate-600 border-opacity-50">
                            <span class="text-xs text-slate-400 font-semibold w-1/3">${r.label}</span>
                            <span class="w-2/3 text-left ${r.color}">${r.value}</span>
                        </div>
                    `).join('')}
                </div>
                <div class="mt-6 p-4 rounded-lg bg-amber-900 bg-opacity-20 border border-amber-700 border-opacity-40">
                    <p class="text-xs text-amber-200 text-center">
                        🛡️ هذه المعاملة مسجلة بشكل دائم وغير قابلة للتعديل أو الحذف — سجل تدقيق مالي منفذ
                        <br>
                        <span class="text-amber-400 opacity-75">This transaction is permanently recorded in the immutable audit trail.</span>
                    </p>
                </div>
            `;

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeCashTransactionModal() {
            const modal = document.getElementById('cash-transaction-modal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        // Analytics
        let paymentChart = null;
        let productsChart = null;

        function renderAnalytics() {
            let totalSales = 0;
            let netProfit = 0;

            salesInvoices.forEach(inv => {
                totalSales += inv.total;
                netProfit += inv.profit;
            });

            // Show total SALES REVENUE (not cashBalance) as Revenue card
            document.getElementById('total-revenue').textContent = computeTotalSalesRevenue().toFixed(2);
            document.getElementById('net-profit').textContent = netProfit.toFixed(2);
            document.getElementById('invoice-count').textContent = salesInvoices.length;

            // Render صندوق المال Treasury card + mini dashboards
            refreshTreasuryDisplays();

            // Render critical stock table
            const criticalStockTable = document.getElementById('critical-stock-table');
            const criticalItems = inventory.filter(i => i.quantity < 3);
            criticalStockTable.innerHTML = criticalItems.map(i => `
                <tr class="border-t border-slate-700 text-red-400">
                    <td class="px-4 py-2">${i.productCode}</td>
                    <td class="px-4 py-2">${i.productName}</td>
                    <td class="px-4 py-2 font-bold">${i.quantity}</td>
                </tr>
            `).join('');
            if (criticalItems.length === 0) {
                criticalStockTable.innerHTML = `<tr class="border-t border-slate-700"><td colspan="3" class="px-4 py-4 text-center text-slate-400">No critical items / لا توجد مواد حرجة</td></tr>`;
            }

            // Charts are removed per architectural directive — replaced with treasury KPIs.
            // Preserve Chart.js compatibility guards so nothing breaks:
            const pc = document.getElementById('payment-chart');
            if (pc && paymentChart) { paymentChart.destroy(); paymentChart = null; }
            const pr = document.getElementById('products-chart');
            if (pr && productsChart) { productsChart.destroy(); productsChart = null; }
        }

        enforceWarehouseAuth();
        renderWelcomeHeader();

        const logoutBtnSide = document.getElementById('logout-btn-wh');
        if (logoutBtnSide) logoutBtnSide.addEventListener('click', doWarehouseLogout);
        const logoutBtnAction = document.getElementById('wh-logout-action');
        if (logoutBtnAction) logoutBtnAction.addEventListener('click', doWarehouseLogout);
        window.doWarehouseLogout = doWarehouseLogout;

        renderMaterials();
        renderMaterialLedgerFilters();
        renderMaterialLedger();

        window.addEventListener('WhatsAppLiveNotification', function (event) {
            const text = event.detail.text;
            switchView('chat-parser');
            setTimeout(function () {
                const inputElement = document.getElementById('chat-input');
                if (inputElement) {
                    inputElement.value = text;
                    inputElement.dispatchEvent(new Event('input', { bubbles: true }));
                    inputElement.dispatchEvent(new Event('change', { bubbles: true }));
                    parseChat();
                }
            }, 150);
        });

        window.simulateWhatsAppArrival = function (mockText) {
            const defaultText = "انا اسمي احمد من سوريا بدي موبايل شاومي عدد عشرة دفع شام كاش رقم 0992857355";
            const textToSend = mockText || defaultText;
            window.dispatchEvent(new CustomEvent('WhatsAppLiveNotification', {
                detail: { text: textToSend }
            }));
        };

        // ============================================================
        // HIDDEN DEVELOPER SHORTCUT: Ctrl + Shift + Q  →  Factory Reset
        // Completely invisible UI, global keydown interception,
        // whitelist-only LocalStorage removal, then force reload.
        // ============================================================
        (function installHiddenFactoryResetShortcut() {
            const APP_LOCALSTORAGE_KEY_WHITELIST = [
                'materials',
                'inventory',
                'crm_suppliers',
                'crm_purchases',
                'sales_leads',
                'sales_invoices',
                'material_movement_ledger',
                'cash_fund_transactions',
                'cash_balance',
                'cash_balances'
            ];

            function factoryReset() {
                const confirmed = window.confirm(
                    '⚠️  FACTORY RESET — WARNING / تنبيه حذف كامل\n\n' +
                    'This action will PERMANENTLY DELETE ALL application data:\n' +
                    '• Materials, Inventory, Suppliers, Purchase Invoices\n' +
                    '• Sales Leads, Sales Invoices, Material Movement Ledger\n' +
                    '• Cash Fund Transactions, Main Cash Balance\n\n' +
                    'سيتم حذف كل بيانات التطبيق بشكل نهائي ولا يمكن استرجاعها!\n\n' +
                    'Press OK to PERMANENTLY ERASE & RESTART / موافق للحذف وإعادة التشغيل\n' +
                    'Press Cancel to ABORT / إلغاء العملية'
                );
                if (!confirmed) return;

                // Whitelist-only removal — never touches other sites/extensions keys
                APP_LOCALSTORAGE_KEY_WHITELIST.forEach(function (key) {
                    try {
                        localStorage.removeItem(key);
                    } catch (e) { /* swallow private-mode quota exceptions, reload below cleans state */ }
                });

                // Also clear any CRM-scoped key that matches a crm_ or sales_ / purchase_
                // semantic prefix that may have been missed in static list — still safely scoped
                for (let i = localStorage.length - 1; i >= 0; i--) {
                    const key = localStorage.key(i);
                    if (!key) continue;
                    if (
                        key.indexOf('crm_') === 0 ||
                        key.indexOf('sales_') === 0 ||
                        key.indexOf('purchase') !== -1 ||
                        key.indexOf('material') !== -1 ||
                        key.indexOf('inventory') !== -1 ||
                        key.indexOf('supplier') !== -1 ||
                        key.indexOf('cash_') === 0 ||
                        key.indexOf('cash_balance') !== -1 ||
                        key.indexOf('ledger') !== -1 ||
                        key.indexOf('materials') !== -1
                    ) {
                        // Only remove if also in whitelist or matches our strict app-prefix rule
                        if (APP_LOCALSTORAGE_KEY_WHITELIST.indexOf(key) !== -1 ||
                            key.indexOf('crm_') === 0 ||
                            key.indexOf('sales_') === 0 ||
                            key.indexOf('cash_') === 0) {
                            try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
                        }
                    }
                }

                // Force reload so in-memory state reinitializes cleanly via || [] defaults at script top
                try { window.location.reload(true); } catch (e) { window.location.href = window.location.href; }
            }

            document.addEventListener('keydown', function (ev) {
                // Ctrl + Shift + Q  (meta for macOS-compatible variant as well)
                const isCtrlOrMeta = ev.ctrlKey === true || ev.metaKey === true;
                const isShift = ev.shiftKey === true;
                const isQ = (ev.key && ev.key.toLowerCase() === 'q') || ev.keyCode === 81;

                if (isCtrlOrMeta && isShift && isQ) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    ev.stopImmediatePropagation();
                    // defer to next tick to ensure browser doesn't react to the swallowed combo
                    setTimeout(function () { factoryReset(); }, 0);
                }
            }, true);  // capture phase — runs FIRST so we can preventDefault before any other handler
        })();

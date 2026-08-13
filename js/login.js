(function () {
    'use strict';

    const AUTH_STORAGE_KEY = 'wms_auth_session';
    const WAREHOUSE_STORAGE_KEY = 'warehouses';
    const ADMIN_DASHBOARD = 'admin.html';
    const WAREHOUSE_DASHBOARD = 'index.html';

    // ====== Fixed System-Level Admin Account ======
    // The ONLY hard-coded account per requirements (Section 12 exception).
    const ADMIN_ACCOUNT = {
        username: 'admin',
        password: 'admin123',
        role: 'admin'
    };

    function readWarehouses() {
        let list = null;
        try { list = JSON.parse(localStorage.getItem(WAREHOUSE_STORAGE_KEY)); } catch (e) { list = null; }
        return Array.isArray(list) ? list : [];
    }

    function findWarehouse(id) {
        if (id == null) return null;
        return readWarehouses().find(w => String(w.id) === String(id)) || null;
    }

    function resolveAccounts() {
        // Dynamic account list: 1 static admin + N warehouses from localStorage
        const warehouses = readWarehouses();
        const accounts = [ADMIN_ACCOUNT];
        for (const w of warehouses) {
            if (w && w.username && w.password) {
                accounts.push({
                    username: String(w.username),
                    password: String(w.password),
                    role: 'warehouse',
                    warehouseId: w.id
                });
            }
        }
        return accounts;
    }

    function getSession() {
        try { return JSON.parse(sessionStorage.getItem(AUTH_STORAGE_KEY)) || null; }
        catch (e) { return null; }
    }

    function setSession(sessionObj) {
        sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionObj));
    }

    function redirectIfAuthenticated() {
        const session = getSession();
        if (!session || !session.role) return;
        if (session.role === 'admin') {
            window.location.replace(ADMIN_DASHBOARD);
        } else {
            window.location.replace(WAREHOUSE_DASHBOARD);
        }
    }

    function showError(el, message) {
        el.textContent = message;
    }

    document.addEventListener('DOMContentLoaded', function () {
        redirectIfAuthenticated();

        const loginForm = document.getElementById('login-form');
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const errorBox = document.getElementById('login-error');

        if (!loginForm) return;

        loginForm.addEventListener('submit', function (event) {
            event.preventDefault();
            const username = (usernameInput.value || '').trim();
            const password = passwordInput.value;
            showError(errorBox, '');

            if (!username || !password) {
                showError(errorBox, 'يرجى إدخال اسم المستخدم وكلمة المرور.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            const accounts = resolveAccounts();
            const account = accounts.find(a => a.username === username && a.password === password);
            if (!account) {
                showError(errorBox, 'اسم المستخدم أو كلمة المرور غير صحيحة.');
                passwordInput.value = '';
                passwordInput.focus();
                return;
            }

            const session = {
                authenticated: true,
                role: account.role,
                username: account.username,
                loginAt: new Date().toISOString()
            };

            if (account.role === 'warehouse') {
                session.warehouseId = account.warehouseId;
                const wh = findWarehouse(account.warehouseId);
                session.warehouseName = wh ? (wh.name || ('مستودع ' + account.warehouseId)) : ('مستودع ' + account.warehouseId);
                session.warehouseManager = wh ? (wh.manager || '') : '';
            }

            setSession(session);

            if (account.role === 'admin') {
                window.location.replace(ADMIN_DASHBOARD);
            } else {
                window.location.replace(WAREHOUSE_DASHBOARD);
            }
        });
    });
})();

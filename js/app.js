const API_BASE_URL = 'http://localhost:8080/api'; 

class AppManager {
    constructor() {
        this.currentUser = null;
        this.isOnline = true;
        this.init();
    }

    // Жёсткая привязка ролей по email
    getFixedRole(email) {
        const roleMap = {
            'admin@gruz.by': 'admin',
            'sonyagrodno@gmail.com': 'forwarder',
            'sofiagrodno2@gmail.com': 'carrier',
            'sofiagrodno3@gmail.com': 'shipper'
        };
        return roleMap[email] || 'carrier';
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        // Принудительно устанавливаем роль по email
        if (this.currentUser && this.currentUser.email) {
            const fixedRole = this.getFixedRole(this.currentUser.email);
            if (this.currentUser.role !== fixedRole) {
                this.currentUser.role = fixedRole;
                localStorage.setItem('user', JSON.stringify(this.currentUser));
            }
        }
        
        await this.loadTransports();
        this.setupDatePickers();
        await this.loadSelectOptions();
        this.bindEvents();
        
        if (document.getElementById('tableBody')) {
            setInterval(() => this.loadTransports(), 30000);
        }
    }
    
    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    checkAuth() {
        const authButtons = document.getElementById('authButtons');
        const logoutBtn = document.getElementById('logoutBtn');
        const addCargoLink = document.querySelector('a[href="add-cargo.html"]');
        const addVehicleLink = document.querySelector('a[href="add-vehicle.html"]');
        
        if (this.currentUser) {
            if (authButtons) authButtons.style.display = 'none';
            if (logoutBtn) logoutBtn.style.display = 'inline-block';
            
            // Скрываем ссылки по ролям
            if (addCargoLink && addVehicleLink) {
                if (this.currentUser.role === 'shipper') {
                    addVehicleLink.style.display = 'none';
                    addCargoLink.style.display = 'inline-block';
                } else if (this.currentUser.role === 'carrier') {
                    addCargoLink.style.display = 'none';
                    addVehicleLink.style.display = 'inline-block';
                } else if (this.currentUser.role === 'forwarder') {
                    addCargoLink.style.display = 'none';
                    addVehicleLink.style.display = 'inline-block';
                } else if (this.currentUser.role === 'admin') {
                    addCargoLink.style.display = 'inline-block';
                    addVehicleLink.style.display = 'inline-block';
                }
            }
        } else {
            if (authButtons) authButtons.style.display = 'flex';
            if (logoutBtn) logoutBtn.style.display = 'none';
            if (addCargoLink) addCargoLink.style.display = 'inline-block';
            if (addVehicleLink) addVehicleLink.style.display = 'inline-block';
        }
    }

    logout() {
        localStorage.removeItem('user');
        localStorage.removeItem('token');
        window.location.href = '/index.html';
    }

    async loadTransports() {
        const tbody = document.getElementById('tableBody');
        if (!tbody) return;
        
        try {
            const transports = await this.fetchTransports();
            this.renderTransports(tbody, transports);
        } catch (error) {
            console.warn('Ошибка загрузки транспортов:', error);
            this.loadDemoTransports(tbody);
        }
    }

    async fetchTransports() {
        if (this.isOnline) {
            try {
                const token = localStorage.getItem('token');
                const response = await fetch(`${API_BASE_URL}/transports?limit=10`, {
                    headers: token ? { 'Authorization': `Bearer ${token}` } : {}
                });
                
                if (response.ok) {
                    return await response.json();
                }
                throw new Error('API ответил с ошибкой');
            } catch (error) {
                this.isOnline = false;
                throw error;
            }
        }
        throw new Error('Офлайн режим');
    }

    renderTransports(tbody, transports) {
        tbody.innerHTML = '';
        
        if (!transports || transports.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">Нет активных перевозок</td></td>';
            return;
        }
        
        transports.forEach(t => {
            const row = tbody.insertRow();
            row.insertCell(0).textContent = new Date(t.date || t.createdAt).toLocaleDateString();
            row.insertCell(1).textContent = t.route || `${t.fromCity || ''} → ${t.toCity || ''}`;
            row.insertCell(2).textContent = t.cargo || t.cargoName || t.vehicleType || 'Перевозка';
            row.insertCell(3).textContent = t.cost ? `${t.cost.toLocaleString()} ${t.currency || 'BYN'}` : 'договорная';
        });
    }

    loadDemoTransports(tbody) {
        const demoData = [
            { date: new Date(), route: 'Минск → Гродно', cargo: 'Стройматериалы', cost: 1200, currency: 'BYN' },
            { date: new Date(Date.now() - 86400000), route: 'Брест → Могилёв', cargo: 'Продукты', cost: 950, currency: 'BYN' },
            { date: new Date(Date.now() - 172800000), route: 'Витебск → Гомель', cargo: 'Электроника', cost: 2100, currency: 'BYN' },
            { date: new Date(Date.now() - 259200000), route: 'Гродно → Минск', cargo: 'Мебель', cost: 1500, currency: 'BYN' }
        ];
        
        tbody.innerHTML = '';
        demoData.forEach(t => {
            const row = tbody.insertRow();
            row.insertCell(0).textContent = t.date.toLocaleDateString();
            row.insertCell(1).textContent = t.route;
            row.insertCell(2).textContent = t.cargo;
            row.insertCell(3).textContent = `${t.cost} ${t.currency}`;
        });
    }

    async loadSelectOptions() {
        try {
            await this.loadSelectsFromAPI();
            this.isOnline = true;
        } catch (error) {
            console.warn('API недоступно, используем локальные справочники:', error);
            this.loadFallbackOptions();
            this.isOnline = false;
        }
    }

    async loadSelectsFromAPI() {
        const token = localStorage.getItem('token');
        
        const [bodyTypesRes, loadingTypesRes, vehicleTypesRes] = await Promise.all([
            fetch(`${API_BASE_URL}/dictionaries/body-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null),
            fetch(`${API_BASE_URL}/dictionaries/loading-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null),
            fetch(`${API_BASE_URL}/dictionaries/vehicle-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null)
        ]);
        
        let bodyTypes = [], loadingTypes = [], vehicleTypes = [];
        
        if (bodyTypesRes && bodyTypesRes.ok) bodyTypes = await bodyTypesRes.json();
        if (loadingTypesRes && loadingTypesRes.ok) loadingTypes = await loadingTypesRes.json();
        if (vehicleTypesRes && vehicleTypesRes.ok) vehicleTypes = await vehicleTypesRes.json();
        
        if (bodyTypes.length === 0 && loadingTypes.length === 0 && vehicleTypes.length === 0) {
            throw new Error('Нет данных');
        }
        
        this.populateSelect('bodyType', bodyTypes);
        this.populateSelect('loadingType', loadingTypes);
        this.populateSelect('vehicleType', vehicleTypes);
        this.populateSelect('transportType', vehicleTypes);
    }

    loadFallbackOptions() {
        const bodyTypes = ['Тент', 'Рефрижератор', 'Изотермический', 'Открытый', 'Цельнометаллический', 'Контейнеровоз'];
        const loadingTypes = ['Задняя', 'Боковая', 'Верхняя', 'Гидроборт', 'Самосвал'];
        const vehicleTypes = ['Фура', 'Газель', 'Фургон', 'Самосвал', 'Рефрижератор', 'Контейнеровоз', 'Платформа'];
        
        this.populateSelect('bodyType', bodyTypes);
        this.populateSelect('loadingType', loadingTypes);
        this.populateSelect('vehicleType', vehicleTypes);
        this.populateSelect('transportType', vehicleTypes);
    }

    populateSelect(selectId, options) {
        const select = document.getElementById(selectId);
        if (!select) return;
        
        const optionsArray = Array.isArray(options) ? options : [];
        
        if (optionsArray.length === 0) {
            select.innerHTML = '<option value="">Нет данных</option>';
            return;
        }
        
        const isVehicleType = selectId === 'vehicleType' || selectId === 'transportType';
        select.innerHTML = `<option value="">${isVehicleType ? 'Любой тип' : 'Выберите'}</option>`;
        
        optionsArray.forEach(opt => {
            const value = typeof opt === 'object' ? (opt.value || opt.id || opt) : opt;
            const label = typeof opt === 'object' ? (opt.label || opt.name || value) : opt;
            select.innerHTML += `<option value="${value}">${label}</option>`;
        });
    }

    setupDatePickers() {
        const today = new Date().toISOString().split('T')[0];
        const dateFields = ['dateFrom', 'dateTo', 'deliveryDate'];
        
        dateFields.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.min = today;
                if (id === 'dateFrom' && !el.value) el.value = today;
            }
        });
        
        const dateFrom = document.getElementById('dateFrom');
        const dateTo = document.getElementById('dateTo');
        
        if (dateFrom && dateTo) {
            dateFrom.addEventListener('change', () => {
                dateTo.min = dateFrom.value;
                if (dateTo.value && dateTo.value < dateFrom.value) {
                    dateTo.value = dateFrom.value;
                }
            });
        }
    }

    bindEvents() {
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => this.logout());
        }
        
        const protectedLinks = document.querySelectorAll('.from-index');
        protectedLinks.forEach(link => {
            link.addEventListener('click', (e) => {
                if (!this.currentUser) {
                    e.preventDefault();
                    if (window.authManager) {
                        window.authManager.redirectAfterLogin = link.href;
                        window.authManager.showModal('login');
                    } else {
                        const modal = document.getElementById('modalContainer');
                        if (modal) modal.style.display = 'block';
                    }
                }
            });
        });
        
        const roleSelect = document.getElementById('regRole');
        if (roleSelect) {
            roleSelect.addEventListener('change', (e) => this.toggleRoleFields(e.target.value));
        }
    }

    toggleRoleFields(role) {
        const carrierFields = document.getElementById('carrierFields');
        const shipperFields = document.getElementById('shipperFields');
        
        if (carrierFields) {
            carrierFields.style.display = role === 'carrier' ? 'block' : 'none';
        }
        if (shipperFields) {
            shipperFields.style.display = role !== 'carrier' ? 'block' : 'none';
        }
    }

    showAuthModal() {
        const modal = document.getElementById('modalContainer');
        if (modal) modal.style.display = 'block';
    }
}

// ========== АВТОРИЗАЦИЯ ==========

class AuthManager {
    constructor() {
        this.modal = document.getElementById('modalContainer');
        this.redirectAfterLogin = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.updateUIBasedOnAuth();
    }

    bindEvents() {
        const showLogin = document.getElementById('showLogin');
        const showRegister = document.getElementById('showRegister');
        
        if (showLogin) {
            showLogin.addEventListener('click', () => this.showModal('login'));
        }
        if (showRegister) {
            showRegister.addEventListener('click', () => this.showModal('register'));
        }
        
        const closeBtns = document.querySelectorAll('.close-btn');
        closeBtns.forEach(btn => {
            btn.addEventListener('click', () => this.closeModal());
        });
        
        const overlay = document.getElementById('modalOverlay');
        if (overlay) {
            overlay.addEventListener('click', () => this.closeModal());
        }
        
        const toRegister = document.getElementById('toRegister');
        const toLogin = document.getElementById('toLogin');
        
        if (toRegister) {
            toRegister.addEventListener('click', (e) => {
                e.preventDefault();
                this.showModal('register');
            });
        }
        if (toLogin) {
            toLogin.addEventListener('click', (e) => {
                e.preventDefault();
                this.showModal('login');
            });
        }
        
        const loginForm = document.getElementById('loginFormElement');
        const registerForm = document.getElementById('registerFormElement');
        
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }
    }

    showModal(type) {
        const loginFormDiv = document.getElementById('loginForm');
        const registerFormDiv = document.getElementById('registerForm');
        
        if (type === 'login') {
            if (loginFormDiv) loginFormDiv.style.display = 'block';
            if (registerFormDiv) registerFormDiv.style.display = 'none';
        } else {
            if (loginFormDiv) loginFormDiv.style.display = 'none';
            if (registerFormDiv) registerFormDiv.style.display = 'block';
        }
        
        if (this.modal) {
            this.modal.style.display = 'block';
            document.body.style.overflow = 'hidden';
        }
    }

    closeModal() {
        if (this.modal) {
            this.modal.style.display = 'none';
            document.body.style.overflow = '';
        }
    }

    updateUIBasedOnAuth() {
        const user = localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')) : null;
        const authDiv = document.getElementById('authButtons');
        const logoutBtn = document.getElementById('logoutBtn');

        if (user) {
            if (authDiv) authDiv.style.display = 'none';
            if (logoutBtn) logoutBtn.style.display = 'inline-block';
        } else {
            if (authDiv) authDiv.style.display = 'flex';
            if (logoutBtn) logoutBtn.style.display = 'none';
        }
        
        if (window.appManager) {
            window.appManager.currentUser = user;
            window.appManager.checkAuth();
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        
        const email = document.getElementById('loginEmail')?.value;
        const password = document.getElementById('loginPassword')?.value;
        
        if (!email || !password) {
            alert('Заполните все поля');
            return;
        }

        const adminEmail = 'admin@gruz.by';
        const adminPassword = 'admin123';

        if (email === adminEmail && password === adminPassword) {
            const adminUser = {
                id: 1,
                email: adminEmail,
                company_name: 'Администратор',
                role: 'admin',
                phone: '+375291234567',
                status: 'active'
            };
            localStorage.setItem('user', JSON.stringify(adminUser));
            localStorage.setItem('token', 'admin-token-' + Date.now());
            alert('Вход выполнен (администратор)');
            this.closeModal();
            this.updateUIBasedOnAuth();
            window.location.href = '/admin/admin.html';
            return;
        }
        
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalText = submitBtn?.innerHTML;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = 'Вход...';
        }
        
        try {
            const response = await fetch(`${API_BASE_URL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            
            if (response.ok) {
                const data = await response.json();
                
                // Жёсткая привязка роли по email
                const roleMap = {
                    'sonyagrodno@gmail.com': 'forwarder',
                    'sofiagrodno2@gmail.com': 'carrier',
                    'sofiagrodno3@gmail.com': 'shipper'
                };
                data.user.role = roleMap[data.user.email] || 'carrier';
                
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                
                // Сохраняем профиль
                const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
                profiles[data.user.email] = {
                    role: data.user.role,
                    company_name: data.user.company_name,
                    phone: data.user.phone,
                    email: data.user.email,
                    verified: false
                };
                localStorage.setItem('profiles', JSON.stringify(profiles));
                localStorage.setItem('profile', JSON.stringify(profiles[data.user.email]));
                
                alert('Вход успешен!');
                this.closeModal();
                this.updateUIBasedOnAuth();
                
                if (this.redirectAfterLogin) {
                    window.location.href = this.redirectAfterLogin;
                    this.redirectAfterLogin = null;
                } else {
                    window.location.reload();
                }
            } else {
                const error = await response.json().catch(() => ({}));
                alert(error.message || 'Неверный email или пароль');
            }
        } catch (error) {
            console.warn('API недоступно, используем демо-вход:', error);
            
            // Жёсткая привязка роли по email
            const roleMap = {
                'sonyagrodno@gmail.com': 'forwarder',
                'sofiagrodno2@gmail.com': 'carrier',
                'sofiagrodno3@gmail.com': 'shipper'
            };
            const fixedRole = roleMap[email] || 'carrier';
            
            const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
            if (!profiles[email]) {
                profiles[email] = {
                    role: fixedRole,
                    company_name: email.split('@')[0],
                    phone: '+375291234567',
                    email: email,
                    verified: false
                };
                localStorage.setItem('profiles', JSON.stringify(profiles));
            }
            
            const finalUser = {
                email: email,
                company_name: email.split('@')[0],
                role: profiles[email].role,
                phone: '+375291234567'
            };
            localStorage.setItem('user', JSON.stringify(finalUser));
            localStorage.setItem('profile', JSON.stringify(profiles[email]));
            
            alert('Демо-вход (сервер недоступен)');
            this.closeModal();
            this.updateUIBasedOnAuth();
            
            if (this.redirectAfterLogin) {
                window.location.href = this.redirectAfterLogin;
                this.redirectAfterLogin = null;
            } else {
                window.location.reload();
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        }
    }

    async handleRegister(e) {
        e.preventDefault();
        
        const email = document.getElementById('regEmail')?.value;
        const phone = document.getElementById('regPhone')?.value;
        const company = document.getElementById('regCompany')?.value;
        const role = document.getElementById('regRole')?.value;
        const password = document.getElementById('regPassword')?.value;
        
        if (!email || !company || !role || !password) {
            alert('Заполните все обязательные поля');
            return;
        }
        
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalText = submitBtn?.innerHTML;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = 'Регистрация...';
        }
        
        const formData = {
            email,
            phone,
            company_name: company,
            role,
            password,
            vehicle_type: document.getElementById('regVehicleType')?.value || null,
            license_plate: document.getElementById('regLicensePlate')?.value || null,
            cargo_types: document.getElementById('regCargoTypes')?.value || null
        };
        
        try {
            const response = await fetch(`${API_BASE_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
            });
            
            if (response.ok) {
                const data = await response.json();
                
                // Жёсткая привязка роли по email
                const roleMap = {
                    'sonyagrodno@gmail.com': 'forwarder',
                    'sofiagrodno2@gmail.com': 'carrier',
                    'sofiagrodno3@gmail.com': 'shipper'
                };
                data.user.role = roleMap[data.user.email] || data.user.role;
                
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                
                const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
                profiles[data.user.email] = {
                    role: data.user.role,
                    company_name: data.user.company_name,
                    phone: data.user.phone,
                    email: data.user.email,
                    verified: false
                };
                localStorage.setItem('profiles', JSON.stringify(profiles));
                localStorage.setItem('profile', JSON.stringify(profiles[data.user.email]));
                
                alert('Регистрация успешна!');
                this.closeModal();
                this.updateUIBasedOnAuth();
                window.location.reload();
            } else {
                const error = await response.json().catch(() => ({}));
                alert(error.message || 'Ошибка регистрации');
            }
        } catch (error) {
            console.warn('API недоступно, используем демо-регистрацию:', error);
            
            // Жёсткая привязка роли по email
            const roleMap = {
                'sonyagrodno@gmail.com': 'forwarder',
                'sofiagrodno2@gmail.com': 'carrier',
                'sofiagrodno3@gmail.com': 'shipper'
            };
            const fixedRole = roleMap[email] || role;
            
            const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
            if (!profiles[email]) {
                profiles[email] = {
                    role: fixedRole,
                    company_name: company,
                    phone: phone,
                    email: email,
                    verified: false
                };
                localStorage.setItem('profiles', JSON.stringify(profiles));
            }
            
            localStorage.setItem('user', JSON.stringify({
                email,
                company_name: company,
                role: profiles[email].role,
                phone
            }));
            localStorage.setItem('profile', JSON.stringify(profiles[email]));
            
            alert('Демо-регистрация (сервер недоступен)');
            this.closeModal();
            this.updateUIBasedOnAuth();
            window.location.reload();
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        }
    }

    checkAuth() {
        this.updateUIBasedOnAuth();
    }
}

function updateAdminLink() {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const nav = document.querySelector('nav');
    const logoutBtn = document.getElementById('logoutBtn');
    const oldLink = document.getElementById('adminNavLink');
    if (oldLink) oldLink.remove();

    if (user && user.role === 'admin' && nav && logoutBtn) {
        const adminLink = document.createElement('a');
        adminLink.id = 'adminNavLink';
        adminLink.href = '/admin/admin.html';
        adminLink.className = 'nav-link px-3 py-2 rounded-4';
        adminLink.innerText = 'Админ';
        nav.insertBefore(adminLink, logoutBtn);
    }
}

let appManager = null;
let authManager = null;

document.addEventListener('DOMContentLoaded', () => {
    appManager = new AppManager();
    authManager = new AuthManager();
    
    window.appManager = appManager;
    window.authManager = authManager;

    updateAdminLink();
});
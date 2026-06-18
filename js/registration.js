class RegistrationManager {
    constructor() {
        this.currentUser = null;
        this.isOnline = true;
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        const body = document.body;
        const isProfilePage = body?.dataset?.page === 'profile';
        
        if (isProfilePage) {
            await this.initProfilePage();
        } else {
            this.initAuthModal();
        }
    }

    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    initAuthModal() {
        const modal = document.getElementById('modalContainer');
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
        
        const roleSelect = document.getElementById('regRole');
        if (roleSelect) {
            roleSelect.addEventListener('change', (e) => this.toggleRoleFields(e.target.value));
        }
        
        document.querySelectorAll('.from-index').forEach(link => {
            link.addEventListener('click', (e) => {
                if (!this.currentUser) {
                    e.preventDefault();
                    this.redirectAfterLogin = link.href;
                    this.showModal('login');
                }
            });
        });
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
        
        const modal = document.getElementById('modalContainer');
        if (modal) {
            modal.style.display = 'block';
            document.body.style.overflow = 'hidden';
        }
    }

    closeModal() {
        const modal = document.getElementById('modalContainer');
        if (modal) {
            modal.style.display = 'none';
            document.body.style.overflow = '';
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

    async handleLogin(e) {
        e.preventDefault();
        
        const email = document.getElementById('loginEmail')?.value;
        const password = document.getElementById('loginPassword')?.value;
        
        if (!email || !password) {
            alert('Заполните все поля');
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
                    'admin@gruz.by': 'admin',
                    'sonyagrodno@gmail.com': 'forwarder',
                    'sofiagrodno2@gmail.com': 'carrier',
                    'sofiagrodno3@gmail.com': 'shipper'
                };
                data.user.role = roleMap[data.user.email] || 'carrier';
                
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
                
                alert('Вход успешен!');
                this.closeModal();
                window.location.reload();
            } else {
                const error = await response.json().catch(() => ({}));
                alert(error.message || 'Неверный email или пароль');
            }
        } catch (error) {
            console.warn('API недоступно, используем демо-вход:', error);
            
            const roleMap = {
                'admin@gruz.by': 'admin',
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
            
            localStorage.setItem('user', JSON.stringify({
                email: email,
                company_name: email.split('@')[0],
                role: profiles[email].role,
                phone: '+375291234567'
            }));
            localStorage.setItem('profile', JSON.stringify(profiles[email]));
            
            alert('Демо-вход (сервер недоступен)');
            this.closeModal();
            window.location.reload();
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
                
                const roleMap = {
                    'admin@gruz.by': 'admin',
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
                window.location.reload();
            } else {
                const error = await response.json().catch(() => ({}));
                alert(error.message || 'Ошибка регистрации');
            }
        } catch (error) {
            console.warn('API недоступно, используем демо-регистрацию:', error);
            
            const roleMap = {
                'admin@gruz.by': 'admin',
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
            window.location.reload();
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        }
    }

    async initProfilePage() {
        if (!this.currentUser) {
            window.location.href = 'index.html';
            return;
        }
        
        await this.loadProfileData();
        this.bindProfileEvents();
        this.loadSavedFiles();
    }

    async loadProfileData() {
        try {
            await this.loadProfileFromAPI();
            this.isOnline = true;
        } catch (error) {
            console.warn('API недоступно, используем localStorage:', error);
            this.loadProfileFromLocalStorage();
            this.isOnline = false;
        }
        this.displayProfileData();
    }

    async loadProfileFromAPI() {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const response = await fetch(`${API_BASE_URL}/profile`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = 'index.html';
            }
            throw new Error('Ошибка загрузки профиля');
        }
        
        this.profileData = await response.json();
    }

    loadProfileFromLocalStorage() {
        const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
        const saved = profiles[this.currentUser.email] || {};
        this.profileData = {
            role: saved.role || this.currentUser.role || 'carrier',
            type: saved.type || 'legal',
            unp: saved.unp || '',
            company_name: saved.company_name || this.currentUser.company_name || '',
            contact_person: saved.contact_person || '',
            address: saved.address || '',
            phones: [saved.phone1 || this.currentUser.phone || '', saved.phone2 || '', saved.phone3 || ''],
            email: this.currentUser.email || saved.email || '',
            verified: saved.verified || false
        };
    }

    displayProfileData() {
        if (!this.profileData) return;
        
        this.setFieldValue('profileRole', this.profileData.role);
        this.setFieldValue('profileType', this.profileData.type);
        this.setFieldValue('profileUnp', this.profileData.unp);
        this.setFieldValue('profileCompany', this.profileData.company_name);
        this.setFieldValue('profileContact', this.profileData.contact_person);
        this.setFieldValue('profileAddress', this.profileData.address);
        this.setFieldValue('profilePhone1', this.profileData.phones?.[0] || '');
        this.setFieldValue('profilePhone2', this.profileData.phones?.[1] || '');
        this.setFieldValue('profilePhone3', this.profileData.phones?.[2] || '');
        this.setFieldValue('profileEmail', this.profileData.email);
        
        this.updateStatusBadge(this.profileData.verified || false);
    }

    setFieldValue(id, value) {
        const el = document.getElementById(id);
        if (el) el.value = value || '';
    }

    updateStatusBadge(verified) {
        const badge = document.getElementById('statusBadge');
        if (!badge) return;
        
        if (verified) {
            badge.className = 'd-inline-flex px-3 py-1 rounded-4 border bg-success-subtle text-success-emphasis';
            badge.innerHTML = '<span class="fw-medium">✓ Подтверждён</span>';
        } else {
            badge.className = 'd-inline-flex px-3 py-1 rounded-4 border bg-warning-subtle text-warning-emphasis';
            badge.innerHTML = '<span class="fw-medium">Не подтверждён</span>';
        }
    }

    bindProfileEvents() {
        const saveBtn = document.getElementById('saveProfile');
        const cancelBtn = document.getElementById('cancelProfile');
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => this.saveProfile());
        }
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => this.displayProfileData());
        }
        
        const certificateInput = document.getElementById('profileCertificate');
        const logoInput = document.getElementById('profileLogo');
        
        if (certificateInput) {
            certificateInput.addEventListener('change', (e) => this.handleFileUpload(e, 'certificate'));
        }
        if (logoInput) {
            logoInput.addEventListener('change', (e) => this.handleFileUpload(e, 'logo'));
        }
    }

    async saveProfile() {
        const profileData = {
            role: document.getElementById('profileRole')?.value,
            type: document.getElementById('profileType')?.value,
            unp: document.getElementById('profileUnp')?.value,
            company_name: document.getElementById('profileCompany')?.value,
            contact_person: document.getElementById('profileContact')?.value,
            address: document.getElementById('profileAddress')?.value,
            phones: [
                document.getElementById('profilePhone1')?.value,
                document.getElementById('profilePhone2')?.value,
                document.getElementById('profilePhone3')?.value
            ].filter(p => p),
            email: document.getElementById('profileEmail')?.value
        };
        
        if (this.isOnline) {
            try {
                await this.saveProfileToAPI(profileData);
                alert('Профиль сохранён на сервере!');
            } catch (error) {
                console.warn('Ошибка сохранения на сервере:', error);
                this.saveProfileToLocalStorage(profileData);
                alert('Сервер недоступен. Профиль сохранён локально.');
            }
        } else {
            this.saveProfileToLocalStorage(profileData);
            alert('Профиль сохранён локально');
        }
        
        if (this.currentUser) {
            this.currentUser.company_name = profileData.company_name;
            this.currentUser.phone = profileData.phones[0];
            this.currentUser.role = profileData.role;
            localStorage.setItem('user', JSON.stringify(this.currentUser));
        }
        
        this.profileData = profileData;
    }

    async saveProfileToAPI(profileData) {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const response = await fetch(`${API_BASE_URL}/profile`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(profileData)
        });
        
        if (!response.ok) {
            throw new Error('Ошибка сохранения');
        }
    }

    saveProfileToLocalStorage(profileData) {
        const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
        profiles[this.currentUser.email] = {
            ...profiles[this.currentUser.email],
            role: profileData.role,
            type: profileData.type,
            unp: profileData.unp,
            company_name: profileData.company_name,
            contact_person: profileData.contact_person,
            address: profileData.address,
            phone1: profileData.phones[0] || '',
            phone2: profileData.phones[1] || '',
            phone3: profileData.phones[2] || '',
            email: profileData.email,
            verified: profiles[this.currentUser.email]?.verified || false
        };
        localStorage.setItem('profiles', JSON.stringify(profiles));
        localStorage.setItem('profile', JSON.stringify(profiles[this.currentUser.email]));
    }

    handleFileUpload(e, type) {
        const file = e.target.files[0];
        if (!file) return;
        
        const nameEl = document.getElementById(type === 'certificate' ? 'certificateName' : 'logoName');
        if (nameEl) nameEl.textContent = file.name;
        
        if (type === 'logo') {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const preview = document.getElementById('logoPreview');
                if (preview) {
                    preview.innerHTML = `<img src="${ev.target.result}" alt="Логотип" style="max-width: 120px; border-radius: 8px;">`;
                }
            };
            reader.readAsDataURL(file);
        }
        
        if (this.isOnline) {
            this.uploadFileToAPI(file, type).catch(() => {
                this.saveFileToLocalStorage(file, type);
            });
        } else {
            this.saveFileToLocalStorage(file, type);
        }
    }

    async uploadFileToAPI(file, type) {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);
        
        const response = await fetch(`${API_BASE_URL}/profile/upload`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
            body: formData
        });
        
        if (!response.ok) throw new Error('Ошибка загрузки');
        
        if (type === 'certificate') {
            this.updateStatusBadge(true);
        }
        
        alert(`${type === 'certificate' ? 'Сертификат' : 'Логотип'} загружен на сервер`);
    }

    saveFileToLocalStorage(file, type) {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const fileData = {
                name: file.name,
                type: file.type,
                data: ev.target.result,
                uploadedAt: new Date().toISOString()
            };
            
            const key = type === 'certificate' ? 'certificate' : 'logo';
            localStorage.setItem(key, JSON.stringify(fileData));
            
            if (type === 'certificate') {
                const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
                if (profiles[this.currentUser.email]) {
                    profiles[this.currentUser.email].verified = true;
                    localStorage.setItem('profiles', JSON.stringify(profiles));
                    localStorage.setItem('profile', JSON.stringify(profiles[this.currentUser.email]));
                }
                this.updateStatusBadge(true);
            }
            
            alert(`${type === 'certificate' ? 'Сертификат' : 'Логотип'} сохранён локально`);
        };
        reader.readAsDataURL(file);
    }

    loadSavedFiles() {
        const savedLogo = localStorage.getItem('logo');
        if (savedLogo) {
            try {
                const logoData = JSON.parse(savedLogo);
                const preview = document.getElementById('logoPreview');
                if (preview && logoData.data) {
                    preview.innerHTML = `<img src="${logoData.data}" alt="Логотип" style="max-width: 120px; border-radius: 8px;">`;
                }
                const logoName = document.getElementById('logoName');
                if (logoName && logoData.name) logoName.textContent = logoData.name;
            } catch (e) {}
        }
        
        const savedCert = localStorage.getItem('certificate');
        if (savedCert) {
            try {
                const certData = JSON.parse(savedCert);
                const certName = document.getElementById('certificateName');
                if (certName && certData.name) certName.textContent = certData.name;
            } catch (e) {}
        }
    }
}

let registrationManager = null;

document.addEventListener('DOMContentLoaded', () => {
    registrationManager = new RegistrationManager();
    window.registrationManager = registrationManager;
});
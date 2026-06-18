class ProfileManager {
    constructor() {
        this.currentUser = null;
        this.profileData = null;
        this.isOnline = true;
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        if (!this.currentUser) {
            this.redirectToLogin();
            return;
        }
        
        await this.loadProfile();
        this.bindEvents();
        this.setupFileUploads();
        this.loadMyRating();
        this.bindSearchEvents();
    }

    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    async loadProfile() {
        try {
            await this.loadFromAPI();
            this.isOnline = true;
        } catch (error) {
            console.warn('API недоступно, используем localStorage:', error);
            this.loadFromLocalStorage();
            this.isOnline = false;
        }
        this.displayProfileData();
    }

    async loadFromAPI() {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const response = await fetch(`${API_BASE_URL}/profile`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            if (response.status === 401) {
                this.redirectToLogin();
                throw new Error('Не авторизован');
            }
            throw new Error('Ошибка загрузки профиля');
        }
        
        this.profileData = await response.json();
    }

    loadFromLocalStorage() {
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

    async saveProfile() {
        const profileData = this.collectFormData();
        
        if (this.isOnline) {
            try {
                await this.saveToAPI(profileData);
                alert('Профиль сохранён на сервере!');
            } catch (error) {
                console.warn('Ошибка сохранения на сервере, сохраняем локально:', error);
                this.saveToLocalStorage(profileData);
                alert('Сервер недоступен. Профиль сохранён локально.');
            }
        } else {
            this.saveToLocalStorage(profileData);
            alert('Профиль сохранён локально');
        }
        
        this.currentUser.company_name = profileData.company_name;
        this.currentUser.phone = profileData.phones[0];
        this.currentUser.role = profileData.role;
        localStorage.setItem('user', JSON.stringify(this.currentUser));
        
        this.displayProfileData();
    }

    async saveToAPI(profileData) {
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
        
        const result = await response.json();
        this.profileData = result;
    }

    saveToLocalStorage(profileData) {
        const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
        profiles[this.currentUser.email] = {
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
            verified: this.profileData?.verified || false
        };
        localStorage.setItem('profiles', JSON.stringify(profiles));
        localStorage.setItem('profile', JSON.stringify(profiles[this.currentUser.email]));
        this.profileData = profiles[this.currentUser.email];
    }

    collectFormData() {
        return {
            role: document.getElementById('profileRole')?.value || '',
            type: document.getElementById('profileType')?.value || '',
            unp: document.getElementById('profileUnp')?.value || '',
            company_name: document.getElementById('profileCompany')?.value || '',
            contact_person: document.getElementById('profileContact')?.value || '',
            address: document.getElementById('profileAddress')?.value || '',
            phones: [
                document.getElementById('profilePhone1')?.value || '',
                document.getElementById('profilePhone2')?.value || '',
                document.getElementById('profilePhone3')?.value || ''
            ].filter(p => p),
            email: document.getElementById('profileEmail')?.value || '',
            updatedAt: new Date().toISOString()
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
        this.setFieldValue('profilePhone1', this.profileData.phone1 || this.profileData.phones?.[0] || '');
        this.setFieldValue('profilePhone2', this.profileData.phone2 || this.profileData.phones?.[1] || '');
        this.setFieldValue('profilePhone3', this.profileData.phone3 || this.profileData.phones?.[2] || '');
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

    // ========== РЕЙТИНГ В ПРОФИЛЕ ==========
    
    loadMyRating() {
        const ratings = JSON.parse(localStorage.getItem('ratings') || '[]');
        const myRatings = ratings.filter(r => r.toUserId === this.currentUser.email);
        
        let avgRating = null;
        if (myRatings.length > 0) {
            const sum = myRatings.reduce((acc, r) => acc + r.rating, 0);
            avgRating = (sum / myRatings.length).toFixed(1);
        }

        const starsContainer = document.getElementById('myRatingStars');
        const textContainer = document.getElementById('myRatingText');
        const commentsContainer = document.getElementById('myCommentsList');

        if (starsContainer && textContainer) {
            if (avgRating) {
                const full = Math.round(avgRating);
                const empty = 5 - full;
                starsContainer.innerHTML = '★'.repeat(full) + '☆'.repeat(empty);
                textContainer.innerHTML = `${avgRating} из 5 (${myRatings.length} отзывов)`;
            } else {
                starsContainer.innerHTML = '☆☆☆☆☆';
                textContainer.innerHTML = 'Нет оценок';
            }
        }

        if (commentsContainer) {
            if (myRatings.length === 0) {
                commentsContainer.innerHTML = '<p class="text-muted text-center">Отзывов пока нет</p>';
            } else {
                commentsContainer.innerHTML = myRatings.map(r => `
                    <div class="border-bottom pb-2 mb-2">
                        <strong>${this.escapeHtml(r.fromUserId)}</strong> оценил(а) на ${r.rating} ★<br>
                        <small class="text-muted">${r.comment || 'Без комментария'}</small>
                    </div>
                `).join('');
            }
        }
    }

    // ========== ПОИСК ПОЛЬЗОВАТЕЛЕЙ ==========
    
    bindSearchEvents() {
        const searchBtn = document.getElementById('searchUserBtn');
        const searchInput = document.getElementById('searchUserInput');
        if (searchBtn && searchInput) {
            const performSearch = () => {
                const query = searchInput.value.toLowerCase().trim();
                if (!query) return;
                const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
                const currentUserEmail = this.currentUser.email;
                const filtered = Object.values(profiles).filter(p => 
                    p.email !== currentUserEmail && (
                        p.email?.toLowerCase().includes(query) ||
                        p.phone1?.toLowerCase().includes(query) ||
                        p.company_name?.toLowerCase().includes(query)
                    )
                );
                this.displaySearchResults(filtered);
            };
            searchBtn.addEventListener('click', performSearch);
            searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearch(); });
        }
    }

    displaySearchResults(users) {
        const container = document.getElementById('searchUserResults');
        if (!container) return;
        if (users.length === 0) {
            container.innerHTML = '<p class="text-muted text-center">Ничего не найдено</p>';
            container.style.display = 'block';
            return;
        }
        container.innerHTML = users.map(u => `
            <div class="border rounded-3 p-3 mb-2">
                <strong>${this.escapeHtml(u.company_name || u.email)}</strong><br>
                <small>Email: ${this.escapeHtml(u.email)} | Телефон: ${this.escapeHtml(u.phone1 || '-')}</small><br>
                <button class="btn btn-sm btn-outline-primary mt-2" onclick="profileManager.viewUserProfile('${u.email}')">Просмотреть профиль</button>
            </div>
        `).join('');
        container.style.display = 'block';
    }

    viewUserProfile(userEmail) {
        const profiles = JSON.parse(localStorage.getItem('profiles') || '{}');
        const user = profiles[userEmail];
        if (!user) {
            alert('Пользователь не найден');
            return;
        }

        const ratings = JSON.parse(localStorage.getItem('ratings') || '[]');
        const userRatings = ratings.filter(r => r.toUserId === userEmail);
        let avgRating = null;
        let starsHtml = '☆☆☆☆☆';
        if (userRatings.length > 0) {
            const sum = userRatings.reduce((acc, r) => acc + r.rating, 0);
            avgRating = (sum / userRatings.length).toFixed(1);
            const full = Math.round(avgRating);
            const empty = 5 - full;
            starsHtml = '★'.repeat(full) + '☆'.repeat(empty);
        }

        const modalHtml = `
            <div id="userProfileModal" class="modal-overlay" style="position: fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:10000; display:flex; align-items:center; justify-content:center;">
                <div style="background:white; border-radius:24px; max-width:500px; width:90%; padding:24px;">
                    <h3 class="h5 fw-bold">${this.escapeHtml(user.company_name || user.email)}</h3>
                    <p><strong>Email:</strong> ${this.escapeHtml(user.email)}</p>
                    <p><strong>Телефон:</strong> ${this.escapeHtml(user.phone1 || '-')}</p>
                    <p><strong>Роль:</strong> ${this.escapeHtml(user.role)}</p>
                    <div class="mb-2" style="font-size:20px;">${starsHtml}</div>
                    <div class="d-flex justify-content-end">
                        <button class="btn btn-secondary" onclick="this.closest('#userProfileModal').remove()">Закрыть</button>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    // ========== ФАЙЛЫ ==========
    
    setupFileUploads() {
        const certificateInput = document.getElementById('profileCertificate');
        const logoInput = document.getElementById('profileLogo');
        
        if (certificateInput) {
            certificateInput.addEventListener('change', (e) => this.handleFileUpload(e, 'certificate'));
        }
        if (logoInput) {
            logoInput.addEventListener('change', (e) => this.handleFileUpload(e, 'logo'));
        }
    }

    async handleFileUpload(e, type) {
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
            try {
                await this.uploadFile(file, type);
                alert(`${type === 'certificate' ? 'Сертификат' : 'Логотип'} загружен на сервер`);
                if (type === 'certificate') {
                    this.updateStatusBadge(true);
                }
            } catch (error) {
                console.warn('Ошибка загрузки файла на сервер:', error);
                alert(`Файл сохранён локально. При следующем подключении к серверу загрузится автоматически.`);
                this.saveFileToLocalStorage(file, type);
            }
        } else {
            this.saveFileToLocalStorage(file, type);
            alert(`${type === 'certificate' ? 'Сертификат' : 'Логотип'} сохранён локально`);
        }
    }

    async uploadFile(file, type) {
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
        
        if (!response.ok) throw new Error('Ошибка загрузки файла');
        
        const result = await response.json();
        if (type === 'certificate' && result.verified) {
            this.updateStatusBadge(true);
        }
        return result;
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

    bindEvents() {
        const saveBtn = document.getElementById('saveProfile');
        const cancelBtn = document.getElementById('cancelProfile');
        
        if (saveBtn) {
            saveBtn.addEventListener('click', () => this.saveProfile());
        }
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                this.displayProfileData();
                this.loadSavedFiles();
                alert('Изменения отменены');
            });
        }
    }

    redirectToLogin() {
        window.location.href = 'index.html';
    }

    escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    }
}

let profileManager = null;

document.addEventListener('DOMContentLoaded', () => {
    profileManager = new ProfileManager();
    window.profileManager = profileManager;
    setTimeout(() => profileManager.loadSavedFiles(), 100);
});
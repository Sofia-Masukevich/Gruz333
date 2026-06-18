
class AddCargoManager {
    constructor() {
        this.currentUser = null;
        this.isOnline = true;
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        if (!this.currentUser) {
            alert('Сначала войдите в систему');
            window.location.href = 'index.html';
            return;
        }
        
        this.displayUserInfo();
        await this.loadSelectOptions();
        this.bindSubmit();
        this.setupDatePickers();
    }

    // ========== РАБОТА С ПОЛЬЗОВАТЕЛЕМ ==========
    
    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    displayUserInfo() {
        const companyEl = document.getElementById('userCompany');
        const phoneEl = document.getElementById('userPhone');
        
        if (companyEl) {
            companyEl.textContent = this.currentUser.company_name || 'Не указано';
        }
        if (phoneEl) {
            phoneEl.textContent = this.currentUser.phone || 'Не указан';
        }
    }

    // ========== ЗАГРУЗКА СПРАВОЧНИКОВ ==========
    
    async loadSelectOptions() {
        try {
            await this.loadFromAPI();
            this.isOnline = true;
        } catch (error) {
            console.warn('API недоступно, используем локальные справочники:', error);
            this.loadFallbackOptions();
            this.isOnline = false;
        }
    }

    async loadFromAPI() {
        const token = localStorage.getItem('token');
        
        const [bodyTypesRes, loadingTypesRes] = await Promise.all([
            fetch(`${API_BASE_URL}/dictionaries/body-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null),
            fetch(`${API_BASE_URL}/dictionaries/loading-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null)
        ]);
        
        let bodyTypes = [], loadingTypes = [];
        
        if (bodyTypesRes && bodyTypesRes.ok) {
            bodyTypes = await bodyTypesRes.json();
        }
        if (loadingTypesRes && loadingTypesRes.ok) {
            loadingTypes = await loadingTypesRes.json();
        }
        
        if (bodyTypes.length === 0 && loadingTypes.length === 0) {
            throw new Error('Нет данных');
        }
        
        this.populateSelect('bodyType', bodyTypes);
        this.populateSelect('loadingType', loadingTypes);
    }

    loadFallbackOptions() {
        const bodyTypes = ['Тент', 'Рефрижератор', 'Изотермический', 'Открытый', 'Цельнометаллический', 'Контейнеровоз'];
        const loadingTypes = ['Задняя', 'Боковая', 'Верхняя', 'Гидроборт', 'Самосвал'];
        
        this.populateSelect('bodyType', bodyTypes);
        this.populateSelect('loadingType', loadingTypes);
    }

    populateSelect(selectId, options) {
        const select = document.getElementById(selectId);
        if (!select) return;
        
        const optionsArray = Array.isArray(options) ? options : [];
        
        if (optionsArray.length === 0) {
            select.innerHTML = '<option value="">Нет данных</option>';
            return;
        }
        
        select.innerHTML = '<option value="">Выберите</option>';
        
        optionsArray.forEach(opt => {
            const value = typeof opt === 'object' ? (opt.value || opt.id || opt) : opt;
            const label = typeof opt === 'object' ? (opt.label || opt.name || value) : opt;
            select.innerHTML += `<option value="${value}">${label}</option>`;
        });
    }

    // ========== ДАТЫ ==========
    
    setupDatePickers() {
        const today = new Date().toISOString().split('T')[0];
        
        const dateFrom = document.getElementById('dateFrom');
        const dateTo = document.getElementById('dateTo');
        const deliveryDate = document.getElementById('deliveryDate');
        
        if (dateFrom) {
            dateFrom.min = today;
            if (!dateFrom.value) dateFrom.value = today;
        }
        if (dateTo) {
            dateTo.min = today;
        }
        if (deliveryDate) {
            deliveryDate.min = today;
        }
        
        // Логика: дата "до" не может быть раньше даты "от"
        if (dateFrom && dateTo) {
            dateFrom.addEventListener('change', () => {
                dateTo.min = dateFrom.value;
                if (dateTo.value && dateTo.value < dateFrom.value) {
                    dateTo.value = dateFrom.value;
                }
            });
        }
    }

    // ========== ОТПРАВКА ДАННЫХ ==========
    
    bindSubmit() {
        const form = document.getElementById('addCargoForm');
        if (form) {
            form.addEventListener('submit', (e) => this.handleSubmit(e));
        }
    }

    async handleSubmit(e) {
        e.preventDefault();
        
        const cargoData = this.collectFormData();
        
        // Валидация
        if (!cargoData.cargoName) {
            alert('Укажите наименование груза');
            return;
        }
        
        if (!cargoData.fromCity || !cargoData.toCity) {
            alert('Укажите маршрут (город отправления и назначения)');
            return;
        }
        
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalText = submitBtn?.innerHTML;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = 'Сохранение...';
        }
        
        try {
            const result = await this.saveCargo(cargoData);
            
            if (result) {
                alert('Груз успешно добавлен!');
                window.location.href = 'requests.html';
            } else {
                alert('Ошибка при сохранении груза');
            }
        } catch (error) {
            console.error('Ошибка:', error);
            alert('Произошла ошибка. Попробуйте позже.');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        }
    }

    collectFormData() {
        // Получение выбранных телефонов
        const phones = [];
        const phone1 = document.getElementById('phone1');
        const phone2 = document.getElementById('phone2');
        const phone3 = document.getElementById('phone3');
        
        if (phone1?.checked) phones.push(phone1.value || '+375 (29) 123-45-67');
        if (phone2?.checked) phones.push(phone2.value || '+375 (33) 987-65-43');
        if (phone3?.checked) {
            const customPhone = prompt('Введите номер телефона:', '+375');
            if (customPhone) phones.push(customPhone);
        }
        
        return {
            userId: this.currentUser.email,
            userName: this.currentUser.company_name || this.currentUser.email,
            dateFrom: document.getElementById('dateFrom')?.value || null,
            dateTo: document.getElementById('dateTo')?.value || null,
            fromRegion: document.getElementById('fromRegion')?.value || null,
            fromCity: document.getElementById('fromCity')?.value || null,
            toRegion: document.getElementById('toRegion')?.value || null,
            toCity: document.getElementById('toCity')?.value || null,
            cargoName: document.getElementById('cargoName')?.value || null,
            weight: parseFloat(document.getElementById('weight')?.value) || null,
            volume: parseFloat(document.getElementById('volume')?.value) || null,
            bodyType: document.getElementById('bodyType')?.value || null,
            loadingType: document.getElementById('loadingType')?.value || null,
            pallets: document.getElementById('pallets')?.value || 'no',
            palletsCount: parseInt(document.getElementById('palletsCount')?.value) || null,
            length: parseFloat(document.getElementById('length')?.value) || null,
            width: parseFloat(document.getElementById('width')?.value) || null,
            height: parseFloat(document.getElementById('height')?.value) || null,
            vehiclesCount: parseInt(document.getElementById('vehiclesCount')?.value) || 1,
            roundTrip: document.getElementById('roundTrip')?.checked || false,
            cost: parseFloat(document.getElementById('cost')?.value) || null,
            currency: document.getElementById('currency')?.value || 'byn',
            negotiable: document.getElementById('negotiable')?.checked || false,
            paymentType: document.querySelector('input[name="payment"]:checked')?.value || 'cash',
            vat: document.getElementById('vat')?.checked || false,
            deliveryDate: document.getElementById('deliveryDate')?.value || null,
            notes: document.getElementById('notes')?.value || null,
            phones: phones,
            status: 'active',
            createdAt: new Date().toISOString()
        };
    }

    // ========== СОХРАНЕНИЕ (API + FALLBACK) ==========
    
    async saveCargo(cargoData) {
        if (this.isOnline) {
            try {
                const result = await this.saveToAPI(cargoData);
                return result;
            } catch (error) {
                console.warn('API недоступно, сохраняем в localStorage:', error);
                this.saveToLocalStorage(cargoData);
                return true;
            }
        } else {
            this.saveToLocalStorage(cargoData);
            return true;
        }
    }

    saveToLocalStorage(cargoData) {
        let cargos = JSON.parse(localStorage.getItem('cargos') || '[]');
        
        const newCargo = {
            ...cargoData,
            id: Date.now(),
            createdAt: new Date().toISOString()
        };
        
        cargos.push(newCargo);
        localStorage.setItem('cargos', JSON.stringify(cargos));
        
        const stats = JSON.parse(localStorage.getItem('stats') || '{}');
        stats.totalCargos = (stats.totalCargos || 0) + 1;
        localStorage.setItem('stats', JSON.stringify(stats));
        
        return true;
    }

    async saveToAPI(cargoData) {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const response = await fetch(`${API_BASE_URL}/cargos`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(cargoData)
        });
        
        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Ошибка сохранения');
        }
        
        return await response.json();
    }
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========
let addCargoManager = null;

document.addEventListener('DOMContentLoaded', () => {
    addCargoManager = new AddCargoManager();
    window.addCargoManager = addCargoManager;
});
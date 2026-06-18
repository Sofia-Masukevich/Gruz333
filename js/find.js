
class FindManager {
    constructor() {
        this.currentUser = null;
        this.currentSearchType = 'cargo'; // 'cargo' или 'vehicle'
        this.searchResults = [];
        this.isOnline = true;
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        await this.loadSelectOptions();
        this.bindEvents();
        this.setupDatePickers();
        
        // Проверяем, есть ли сохраненные параметры поиска из sessionStorage
        this.loadSavedSearch();
    }

    // ========== РАБОТА С ПОЛЬЗОВАТЕЛЕМ ==========
    
    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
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
        
        const [vehicleTypesRes, loadingTypesRes] = await Promise.all([
            fetch(`${API_BASE_URL}/dictionaries/vehicle-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null),
            fetch(`${API_BASE_URL}/dictionaries/loading-types`, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            }).catch(() => null)
        ]);
        
        let vehicleTypes = [], loadingTypes = [];
        
        if (vehicleTypesRes && vehicleTypesRes.ok) {
            vehicleTypes = await vehicleTypesRes.json();
        }
        if (loadingTypesRes && loadingTypesRes.ok) {
            loadingTypes = await loadingTypesRes.json();
        }
        
        if (vehicleTypes.length === 0 && loadingTypes.length === 0) {
            throw new Error('Нет данных');
        }
        
        this.populateSelect('vehicleType', vehicleTypes);
        this.populateSelect('loadingType', loadingTypes);
    }

    loadFallbackOptions() {
        const vehicleTypes = ['Фура', 'Газель', 'Фургон', 'Самосвал', 'Рефрижератор', 'Контейнеровоз', 'Платформа', 'Цементовоз'];
        const loadingTypes = ['Задняя', 'Боковая', 'Верхняя', 'Гидроборт', 'Самосвал'];
        
        this.populateSelect('vehicleType', vehicleTypes);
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
        
        select.innerHTML = '<option value="">Любой</option>';
        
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
        
        if (dateFrom) {
            dateFrom.min = today;
        }
        if (dateTo) {
            dateTo.min = today;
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

    // ========== СОБЫТИЯ ==========
    
    bindEvents() {
        // Переключение типа поиска (груз/транспорт)
        const choiceBtns = document.querySelectorAll('.choice-btn');
        choiceBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                choiceBtns.forEach(b => {
                    b.classList.remove('btn-primary');
                    b.classList.add('btn-outline-primary');
                });
                btn.classList.remove('btn-outline-primary');
                btn.classList.add('btn-primary');
                this.currentSearchType = btn.dataset.type;
            });
        });
        
        // Отправка формы поиска
        const searchForm = document.getElementById('searchForm');
        if (searchForm) {
            searchForm.addEventListener('submit', (e) => this.handleSearch(e));
        }
    }

    // ========== ПОИСК ==========
    
    async handleSearch(e) {
        e.preventDefault();
        
        const searchParams = this.collectSearchParams();
        
        // Сохраняем параметры в sessionStorage для восстановления после перезагрузки
        sessionStorage.setItem('searchParams', JSON.stringify(searchParams));
        
        // Показываем индикатор загрузки
        this.showLoading();
        
        try {
            const results = await this.performSearch(searchParams);
            this.searchResults = results;
            this.displayResults(results);
            
            // Обновляем счетчик
            const countEl = document.getElementById('resultsCount');
            if (countEl) countEl.textContent = results.length;
            
            // Показываем блок с результатами
            const resultsDiv = document.getElementById('searchResults');
            if (resultsDiv) resultsDiv.style.display = 'block';
            
        } catch (error) {
            console.error('Ошибка поиска:', error);
            this.showError('Ошибка при выполнении поиска. Попробуйте позже.');
        }
    }

    collectSearchParams() {
        return {
            type: this.currentSearchType,
            dateFrom: document.getElementById('dateFrom')?.value || null,
            dateTo: document.getElementById('dateTo')?.value || null,
            fromRegion: document.getElementById('fromRegion')?.value || null,
            fromCity: document.getElementById('fromCity')?.value || null,
            toRegion: document.getElementById('toRegion')?.value || null,
            toCity: document.getElementById('toCity')?.value || null,
            weightFrom: parseFloat(document.getElementById('weightFrom')?.value) || null,
            weightTo: parseFloat(document.getElementById('weightTo')?.value) || null,
            volumeFrom: parseFloat(document.getElementById('volumeFrom')?.value) || null,
            volumeTo: parseFloat(document.getElementById('volumeTo')?.value) || null,
            vehicleType: document.getElementById('vehicleType')?.value || null,
            loadingType: document.getElementById('loadingType')?.value || null
        };
    }

    async performSearch(params) {
        if (this.isOnline) {
            try {
                return await this.searchFromAPI(params);
            } catch (error) {
                console.warn('API поиск недоступен, используем localStorage:', error);
                return this.searchFromLocalStorage(params);
            }
        } else {
            return this.searchFromLocalStorage(params);
        }
    }

    async searchFromAPI(params) {
        const token = localStorage.getItem('token');
        
        // Строим URL с параметрами
        const urlParams = new URLSearchParams();
        urlParams.append('type', params.type);
        if (params.dateFrom) urlParams.append('dateFrom', params.dateFrom);
        if (params.dateTo) urlParams.append('dateTo', params.dateTo);
        if (params.fromCity) urlParams.append('fromCity', params.fromCity);
        if (params.toCity) urlParams.append('toCity', params.toCity);
        if (params.weightFrom) urlParams.append('weightFrom', params.weightFrom);
        if (params.weightTo) urlParams.append('weightTo', params.weightTo);
        if (params.volumeFrom) urlParams.append('volumeFrom', params.volumeFrom);
        if (params.volumeTo) urlParams.append('volumeTo', params.volumeTo);
        if (params.vehicleType) urlParams.append('vehicleType', params.vehicleType);
        if (params.loadingType) urlParams.append('loadingType', params.loadingType);
        
        const response = await fetch(`${API_BASE_URL}/search?${urlParams.toString()}`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        
        if (!response.ok) {
            throw new Error('Ошибка поиска');
        }
        
        return await response.json();
    }

    searchFromLocalStorage(params) {
        const cargos = JSON.parse(localStorage.getItem('cargos') || '[]');
        const vehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
        const currentUser = this.currentUser;
        
        let results = [];
        
        if (params.type === 'cargo') {
            results = cargos.filter(cargo => {
                if (cargo.userId === currentUser?.email) return false;
                if (cargo.status !== 'active') return false;
                if (params.fromCity && cargo.fromCity !== params.fromCity) return false;
                if (params.toCity && cargo.toCity !== params.toCity) return false;
                if (params.weightFrom && cargo.weight < params.weightFrom) return false;
                if (params.weightTo && cargo.weight > params.weightTo) return false;
                if (params.volumeFrom && cargo.volume < params.volumeFrom) return false;
                if (params.volumeTo && cargo.volume > params.volumeTo) return false;
                return true;
            }).map(c => ({ ...c, itemType: 'cargo', displayType: 'Груз' }));
        } else {
            results = vehicles.filter(vehicle => {
                if (vehicle.userId === currentUser?.email) return false;
                if (vehicle.status !== 'active') return false;
                if (params.fromCity && vehicle.fromCity !== params.fromCity) return false;
                if (params.toCity && vehicle.toCity !== params.toCity) return false;
                if (params.weightFrom && vehicle.tonnage < params.weightFrom) return false;
                if (params.weightTo && vehicle.tonnage > params.weightTo) return false;
                if (params.volumeFrom && vehicle.volume < params.volumeFrom) return false;
                if (params.volumeTo && vehicle.volume > params.volumeTo) return false;
                if (params.vehicleType && vehicle.transportType !== params.vehicleType) return false;
                return true;
            }).map(v => ({ ...v, itemType: 'vehicle', displayType: 'Транспорт' }));
        }
        return results;
    }

    // ========== ОТОБРАЖЕНИЕ РЕЗУЛЬТАТОВ ==========
    
    showLoading() {
        const container = document.getElementById('resultsContainer');
        if (container) {
            container.innerHTML = `
                <div class="col-12 text-center py-5">
                    <div class="spinner-border text-primary" role="status">
                        <span class="visually-hidden">Загрузка...</span>
                    </div>
                    <p class="mt-2 text-muted">Поиск...</p>
                </div>
            `;
        }
    }

    showError(message) {
        const container = document.getElementById('resultsContainer');
        if (container) {
            container.innerHTML = `
                <div class="col-12">
                    <div class="alert alert-danger text-center py-4">
                        <p class="mb-0">${message}</p>
                    </div>
                </div>
            `;
        }
    }

    displayResults(results) {
        const container = document.getElementById('resultsContainer');
        if (!container) return;
        
        if (results.length === 0) {
            container.innerHTML = `
                <div class="col-12">
                    <div class="text-center py-5 text-muted">
                        <p class="mb-0">Ничего не найдено</p>
                        <p class="small mt-2">Попробуйте изменить параметры поиска</p>
                    </div>
                </div>
            `;
            return;
        }
        
        container.innerHTML = results.map(item => {
            const alreadyResponded = this.checkIfResponded(item.id, item.itemType);
            
            return `
                <div class="col-md-6 col-lg-4">
                    <div class="card h-100 shadow-sm">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-start mb-2">
                                <span class="badge ${item.itemType === 'cargo' ? 'bg-primary' : 'bg-success'}">${item.displayType}</span>
                                <small class="text-muted">от ${item.userName || item.userId}</small>
                            </div>
                            <h5 class="card-title mt-2">${item.cargoName || (item.tonnage ? item.tonnage + ' т' : 'Транспорт')}</h5>
                            <p class="card-text mb-1">
                                <strong>Маршрут:</strong> ${item.fromCity || '?'} → ${item.toCity || '?'}
                            </p>
                            ${item.weight ? `<p class="card-text mb-1"><strong>Масса:</strong> ${item.weight} т</p>` : ''}
                            ${item.tonnage ? `<p class="card-text mb-1"><strong>Тоннаж:</strong> ${item.tonnage} т</p>` : ''}
                            ${item.volume ? `<p class="card-text mb-1"><strong>Объем:</strong> ${item.volume} м³</p>` : ''}
                            <p class="card-text mb-2">
                                <strong>Стоимость:</strong> ${item.cost ? item.cost + ' ' + (item.currency || 'BYN') : 'договорная'}
                            </p>
                            ${!alreadyResponded ? 
                                `<button class="btn btn-primary btn-sm w-100 mt-2" onclick="window.findManager.respondToItem(${item.id}, '${item.itemType}')">Откликнуться</button>` : 
                                '<span class="badge bg-secondary w-100 mt-2 py-2">Отклик уже отправлен</span>'
                            }
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    checkIfResponded(itemId, type) {
        if (!this.currentUser) return false;
        
        const responses = JSON.parse(localStorage.getItem('responses') || '[]');
        return responses.some(r => r.itemId === itemId && r.userId === this.currentUser.email);
    }

    // ========== ОТКЛИК ==========
    
    async respondToItem(itemId, type) {
        if (!this.currentUser) {
            alert('Сначала войдите в систему');
            window.location.href = 'index.html';
            return;
        }
        
        // Проверяем, не откликался ли уже
        const alreadyResponded = this.checkIfResponded(itemId, type);
        if (alreadyResponded) {
            alert('Вы уже откликались на это объявление');
            return;
        }
        
        try {
            const result = await this.sendResponse(itemId, type);
            
            if (result) {
                alert('Отклик отправлен! Владелец свяжется с вами.');
                // Обновляем отображение, чтобы кнопка исчезла
                this.displayResults(this.searchResults);
            } else {
                alert('Ошибка при отправке отклика');
            }
        } catch (error) {
            console.error('Ошибка:', error);
            alert('Произошла ошибка. Попробуйте позже.');
        }
    }

    async sendResponse(itemId, type) {
        if (this.isOnline) {
            try {
                return await this.sendResponseToAPI(itemId, type);
            } catch (error) {
                console.warn('API недоступно, сохраняем в localStorage:', error);
                return this.sendResponseToLocalStorage(itemId, type);
            }
        } else {
            return this.sendResponseToLocalStorage(itemId, type);
        }
    }

    async sendResponseToAPI(itemId, type) {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Нет токена');
        
        const response = await fetch(`${API_BASE_URL}/responses`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ itemId, type })
        });
        
        if (!response.ok) {
            throw new Error('Ошибка отправки');
        }
        
        return await response.json();
    }

    sendResponseToLocalStorage(itemId, type) {
        let responses = JSON.parse(localStorage.getItem('responses') || '[]');
        
        const newResponse = {
            id: Date.now(),
            itemId: itemId,
            type: type,
            userId: this.currentUser.email,
            userName: this.currentUser.company_name || this.currentUser.email,
            status: 'pending',
            createdAt: new Date().toISOString()
        };
        
        responses.push(newResponse);
        localStorage.setItem('responses', JSON.stringify(responses));
        
        return newResponse;
    }

    // ========== ВОССТАНОВЛЕНИЕ ПОИСКА ==========
    
    loadSavedSearch() {
        const savedParams = sessionStorage.getItem('searchParams');
        if (savedParams) {
            try {
                const params = JSON.parse(savedParams);
                this.restoreSearchForm(params);
                
                // Автоматически выполняем поиск, если есть параметры
                if (params.fromCity || params.toCity || params.weightFrom || params.vehicleType) {
                    setTimeout(() => {
                        document.getElementById('searchForm')?.dispatchEvent(new Event('submit'));
                    }, 100);
                }
            } catch (e) {
                console.error('Ошибка восстановления поиска:', e);
            }
        }
    }

    restoreSearchForm(params) {
        // Восстанавливаем тип поиска
        if (params.type) {
            this.currentSearchType = params.type;
            const btns = document.querySelectorAll('.choice-btn');
            btns.forEach(btn => {
                if (btn.dataset.type === params.type) {
                    btn.classList.remove('btn-outline-primary');
                    btn.classList.add('btn-primary');
                } else {
                    btn.classList.remove('btn-primary');
                    btn.classList.add('btn-outline-primary');
                }
            });
        }
        
        // Восстанавливаем значения полей
        const fields = ['dateFrom', 'dateTo', 'fromRegion', 'fromCity', 'toRegion', 'toCity', 'vehicleType', 'loadingType'];
        fields.forEach(field => {
            const el = document.getElementById(field);
            if (el && params[field]) el.value = params[field];
        });
        
        if (params.weightFrom) document.getElementById('weightFrom').value = params.weightFrom;
        if (params.weightTo) document.getElementById('weightTo').value = params.weightTo;
        if (params.volumeFrom) document.getElementById('volumeFrom').value = params.volumeFrom;
        if (params.volumeTo) document.getElementById('volumeTo').value = params.volumeTo;
    }
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========
let findManager = null;

document.addEventListener('DOMContentLoaded', () => {
    findManager = new FindManager();
    window.findManager = findManager;
});
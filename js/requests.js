class RequestsManager {
    constructor() {
        this.currentUser = null;
        this.allCargos = [];
        this.allVehicles = [];
        this.allResponses = [];
        this.allRatings = [];
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        if (!this.currentUser) {
            const myContainer = document.getElementById('myContainer');
            if (myContainer) {
                myContainer.innerHTML = '<div class="col-12"><div class="alert alert-warning">Войдите в систему</div></div>';
            }
            return;
        }
        
        this.loadFromLocalStorage();
        this.renderAll();
        this.initTabs();
    }

    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    loadFromLocalStorage() {
        this.allCargos = JSON.parse(localStorage.getItem('cargos') || '[]');
        this.allVehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
        this.allResponses = JSON.parse(localStorage.getItem('responses') || '[]');
        this.allRatings = JSON.parse(localStorage.getItem('ratings') || '[]');
    }

    saveToLocalStorage() {
        localStorage.setItem('responses', JSON.stringify(this.allResponses));
        localStorage.setItem('ratings', JSON.stringify(this.allRatings));
    }

    getMyItems() {
        const myCargos = this.allCargos.filter(c => c.userId === this.currentUser.email);
        const myVehicles = this.allVehicles.filter(v => v.userId === this.currentUser.email);
        return [
            ...myCargos.map(c => ({ ...c, type: 'cargo', displayType: 'Груз' })),
            ...myVehicles.map(v => ({ ...v, type: 'vehicle', displayType: 'Машина' }))
        ];
    }

    getIncomingResponses() {
        const myItemIds = [
            ...this.allCargos.filter(c => c.userId === this.currentUser.email).map(c => c.id),
            ...this.allVehicles.filter(v => v.userId === this.currentUser.email).map(v => v.id)
        ];
        return this.allResponses.filter(r => myItemIds.includes(r.itemId) && r.userId !== this.currentUser.email);
    }

    getOutgoingResponses() {
        return this.allResponses.filter(r => r.userId === this.currentUser.email);
    }

    acceptResponse(responseId) {
        const response = this.allResponses.find(r => r.id === responseId);
        if (response) {
            response.status = 'accepted';
            this.saveToLocalStorage();
            alert('Отклик принят! Теперь вы можете завершить перевозку.');
            this.renderAll();
        }
    }

    async completeRequest(responseId) {
        if (!confirm('Подтвердить завершение перевозки?')) return;
        
        const response = this.allResponses.find(r => r.id === responseId);
        let partnerEmail = '';
        let partnerName = '';
        
        if (response) {
            const item = [...this.allCargos, ...this.allVehicles].find(i => i.id === response.itemId);
            if (item) {
                partnerEmail = item.userId || '';
                partnerName = item.userName || item.userId || 'пользователь';
            }
            response.status = 'completed';
            response.completedAt = new Date().toISOString();
            this.saveToLocalStorage();
        }
        
        this.loadFromLocalStorage();
        this.renderAll();
        this.showRatingModal(responseId, partnerName, partnerEmail);
    }

    showRatingModal(responseId, partnerName, partnerEmail) {
        // Удаляем старую модалку, если есть
        const oldModal = document.getElementById('ratingModal');
        if (oldModal) oldModal.remove();
        
        const modalHtml = `
            <div id="ratingModal" class="rating-modal-overlay">
                <div class="rating-modal">
                    <h3 class="h5 mb-3">Оцените перевозку</h3>
                    <p class="text-muted small mb-3">Перевозчик: ${this.escapeHtml(partnerName)}</p>
                    
                    <div class="text-center mb-3" id="ratingStarsContainer">
                        <span class="rating-star" data-rating="1">★</span>
                        <span class="rating-star" data-rating="2">★</span>
                        <span class="rating-star" data-rating="3">★</span>
                        <span class="rating-star" data-rating="4">★</span>
                        <span class="rating-star" data-rating="5">★</span>
                    </div>
                    
                    <div class="mb-3">
                        <textarea id="ratingComment" class="form-control" rows="2" placeholder="Ваш отзыв (необязательно)"></textarea>
                    </div>
                    
                    <div class="d-flex gap-2">
                        <button id="submitRatingBtn" class="btn btn-primary flex-grow-1">Отправить оценку</button>
                        <button id="closeRatingBtn" class="btn btn-secondary">Позже</button>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        
        let selectedRating = 0;
        
        // Навешиваем события на звёзды
        const stars = document.querySelectorAll('.rating-star');
        stars.forEach(star => {
            star.addEventListener('click', function() {
                selectedRating = parseInt(this.getAttribute('data-rating'));
                stars.forEach((s, idx) => {
                    const ratingVal = parseInt(s.getAttribute('data-rating'));
                    if (ratingVal <= selectedRating) {
                        s.classList.add('selected');
                    } else {
                        s.classList.remove('selected');
                    }
                });
            });
        });
        
        document.getElementById('submitRatingBtn').onclick = () => {
            if (selectedRating === 0) {
                alert('Пожалуйста, выберите оценку (1-5)');
                return;
            }
            const comment = document.getElementById('ratingComment').value;
            this.saveRating(responseId, selectedRating, comment, partnerEmail);
            document.getElementById('ratingModal').remove();
            alert('Спасибо за оценку!');
        };
        
        document.getElementById('closeRatingBtn').onclick = () => {
            document.getElementById('ratingModal').remove();
        };
    }

    saveRating(responseId, rating, comment, partnerEmail) {
        const ratingData = {
            id: Date.now(),
            responseId: responseId,
            fromUserId: this.currentUser.email,
            toUserId: partnerEmail,
            rating: rating,
            comment: comment,
            createdAt: new Date().toISOString()
        };
        this.allRatings.push(ratingData);
        this.saveToLocalStorage();
    }

    getAverageRating(userEmail) {
        if (!userEmail) return null;
        const userRatings = this.allRatings.filter(r => r.toUserId === userEmail);
        if (userRatings.length === 0) return null;
        const sum = userRatings.reduce((acc, r) => acc + r.rating, 0);
        return (sum / userRatings.length).toFixed(1);
    }

    renderStars(rating) {
        if (!rating) return '<span class="text-muted small">Нет оценок</span>';
        const full = Math.round(parseFloat(rating));
        const empty = 5 - full;
        return `<span class="rating-stars">
            <span class="star-filled">${'★'.repeat(full)}</span>
            <span class="star-empty">${'☆'.repeat(empty)}</span>
            <span class="text-muted small ms-1">(${rating})</span>
        </span>`;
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

    renderAll() {
        this.renderMyItems();
        this.renderIncomingResponses();
        this.renderOutgoingResponses();
        this.updateCounters();
    }

    renderMyItems() {
        const container = document.getElementById('myContainer');
        if (!container) return;
        
        const items = this.getMyItems();
        
        if (items.length === 0) {
            container.innerHTML = `
                <div class="col-12">
                    <div class="text-center py-5 text-muted">
                        <p>У вас пока нет объявлений</p>
                        <a href="add-cargo.html" class="btn btn-sm btn-primary me-2">Добавить груз</a>
                        <a href="add-vehicle.html" class="btn btn-sm btn-outline-primary">Добавить машину</a>
                    </div>
                </div>
            `;
            return;
        }
        
        container.innerHTML = items.map(item => `
            <div class="col-md-6 col-lg-4">
                <div class="card h-100 shadow-sm">
                    <div class="card-body">
                        <span class="badge ${item.type === 'cargo' ? 'bg-primary' : 'bg-success'} mb-2">${item.displayType}</span>
                        <h5 class="card-title">${this.escapeHtml(item.cargoName || (item.tonnage ? item.tonnage + ' т' : 'Транспорт'))}</h5>
                        <p class="card-text mb-1">${this.escapeHtml(item.fromCity || '?')} → ${this.escapeHtml(item.toCity || '?')}</p>
                        <p class="card-text"><strong>${item.cost || 'договорная'} BYN</strong></p>
                        <button class="btn btn-sm btn-outline-danger mt-2" onclick="requestsManager.deleteItem(${item.id}, '${item.type}')">Удалить</button>
                    </div>
                </div>
            </div>
        `).join('');
    }

    renderIncomingResponses() {
        const container = document.getElementById('incomingContainer');
        if (!container) return;
        
        const responses = this.getIncomingResponses();
        
        if (responses.length === 0) {
            container.innerHTML = '<div class="col-12 text-center text-muted py-5">Нет входящих откликов</div>';
            return;
        }
        
        container.innerHTML = responses.map(r => {
            const item = [...this.allCargos, ...this.allVehicles].find(i => i.id === r.itemId);
            const statusText = r.status === 'accepted' ? 'Принят' : (r.status === 'completed' ? 'Завершён' : 'Ожидает');
            const acceptBtn = r.status === 'pending' 
                ? `<button class="btn btn-sm btn-success mt-2" onclick="requestsManager.acceptResponse(${r.id})">Принять</button>`
                : '';
            const isShipperOwner = this.currentUser.role === 'shipper' && item && item.userId === this.currentUser.email;
const completeBtn = (isShipperOwner && r.status === 'accepted') 
    ? `<button class="btn btn-sm btn-primary mt-2" onclick="requestsManager.completeRequest(${r.id})">Завершить перевозку</button>`
    : '';
            
            return `
                <div class="col-md-6 col-lg-4">
                    <div class="card h-100 shadow-sm border-${r.status === 'accepted' ? 'success' : (r.status === 'completed' ? 'secondary' : 'warning')}">
                        <div class="card-body">
                            <span class="badge bg-info mb-2">Отклик от ${this.escapeHtml(r.userName || r.userId)}</span>
                            <p class="card-text mb-1"><strong>Хочет взять:</strong> ${this.escapeHtml(item?.cargoName || (item?.tonnage ? item.tonnage + ' т' : 'Транспорт'))}</p>
                            <p class="card-text mb-1"><strong>Маршрут:</strong> ${this.escapeHtml(item?.fromCity || '?')} → ${this.escapeHtml(item?.toCity || '?')}</p>
                            <p class="card-text"><strong>Статус:</strong> ${statusText}</p>
                            ${acceptBtn}
                            ${completeBtn}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    renderOutgoingResponses() {
        const container = document.getElementById('outgoingContainer');
        if (!container) return;
        
        const responses = this.getOutgoingResponses();
        
        if (responses.length === 0) {
            container.innerHTML = '<div class="col-12 text-center text-muted py-5">Вы ещё не откликались на объявления</div>';
            return;
        }
        
        container.innerHTML = responses.map(r => {
            const item = [...this.allCargos, ...this.allVehicles].find(i => i.id === r.itemId);
            let statusText = '';
            if (r.status === 'accepted') statusText = 'Принят владельцем';
            else if (r.status === 'completed') statusText = 'Перевозка завершена';
            else statusText = 'Ожидает ответа';
            
            const rating = (r.status === 'completed') ? this.getAverageRating(r.userId) : null;
            const starsHtml = rating ? this.renderStars(rating) : '';
            
            return `
                <div class="col-md-6 col-lg-4">
                    <div class="card h-100 shadow-sm">
                        <div class="card-body">
                            <span class="badge bg-secondary mb-2">Вы откликнулись</span>
                            <p class="card-text mb-1"><strong>Объявление:</strong> ${this.escapeHtml(item?.cargoName || (item?.tonnage ? item.tonnage + ' т' : 'Транспорт'))}</p>
                            <p class="card-text mb-1"><strong>Маршрут:</strong> ${this.escapeHtml(item?.fromCity || '?')} → ${this.escapeHtml(item?.toCity || '?')}</p>
                            <p class="card-text mb-1"><strong>Статус:</strong> ${statusText}</p>
                            ${starsHtml ? `<p class="card-text mb-2"><strong>Ваш рейтинг:</strong> ${starsHtml}</p>` : ''}
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    updateCounters() {
        const myCount = document.getElementById('myCount');
        const incomingCount = document.getElementById('incomingCount');
        const outgoingCount = document.getElementById('outgoingCount');
        
        if (myCount) myCount.innerText = this.getMyItems().length;
        if (incomingCount) incomingCount.innerText = this.getIncomingResponses().length;
        if (outgoingCount) outgoingCount.innerText = this.getOutgoingResponses().length;
    }

    initTabs() {
        const tabs = document.querySelectorAll('button[data-bs-toggle="tab"]');
        tabs.forEach(tab => {
            tab.addEventListener('shown.bs.tab', () => this.renderAll());
        });
    }

    async deleteItem(id, type) {
        if (!confirm('Удалить объявление?')) return;
        
        if (type === 'cargo') {
            let cargos = JSON.parse(localStorage.getItem('cargos') || '[]');
            cargos = cargos.filter(c => c.id !== id);
            localStorage.setItem('cargos', JSON.stringify(cargos));
        } else {
            let vehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
            vehicles = vehicles.filter(v => v.id !== id);
            localStorage.setItem('vehicles', JSON.stringify(vehicles));
        }
        
        this.loadFromLocalStorage();
        this.renderAll();
    }
}

const requestsManager = new RequestsManager();
window.requestsManager = requestsManager;
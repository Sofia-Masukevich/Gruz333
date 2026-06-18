
class AdminManager {
    constructor() {
        this.currentUser = null;
        this.allUsers = [];
        this.allCargos = [];
        this.allVehicles = [];
        this.init();
    }

    async init() {
        this.currentUser = this.getCurrentUser();
        
        if (!this.currentUser || this.currentUser.role !== 'admin') {
            alert('Доступ запрещён. Только для администраторов.');
            window.location.href = 'index.html';
            return;
        }

        const path = window.location.pathname;
        
        if (path.includes('admin-users.html')) {
            await this.loadUsers();
            this.bindUserFilters();
        } else if (path.includes('admin-cargos.html')) {
            await this.loadCargos();
            this.bindCargoFilters();
        } else if (path.includes('admin-vehicles.html')) {
            await this.loadVehicles();
            this.bindVehicleFilters();
        } else {
            await this.loadStats();
        }
    }

    getCurrentUser() {
        const raw = localStorage.getItem('user');
        return raw ? JSON.parse(raw) : null;
    }

    getToken() {
        return localStorage.getItem('token');
    }

    
    async loadStats() {
        try {
            const [users, cargos, vehicles] = await Promise.all([
                this.fetchUsers(),
                this.fetchCargos(),
                this.fetchVehicles()
            ]);
            
            document.getElementById('usersCount').innerText = users.length;
            document.getElementById('cargosCount').innerText = cargos.length;
            document.getElementById('vehiclesCount').innerText = vehicles.length;
            document.getElementById('activeCount').innerText = 
                cargos.filter(c => c.status === 'active').length + 
                vehicles.filter(v => v.status === 'active').length;
        } catch (error) {
            console.error('Ошибка загрузки статистики:', error);
            this.loadStatsFromLocal();
        }
    }

    loadStatsFromLocal() {
        const cargos = JSON.parse(localStorage.getItem('cargos') || '[]');
        const vehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
        const users = JSON.parse(localStorage.getItem('users') || '[]');
        
        document.getElementById('usersCount').innerText = users.length;
        document.getElementById('cargosCount').innerText = cargos.length;
        document.getElementById('vehiclesCount').innerText = vehicles.length;
        document.getElementById('activeCount').innerText = 
            cargos.filter(c => c.status === 'active').length + 
            vehicles.filter(v => v.status === 'active').length;
    }

    
    async fetchUsers() {
        const token = this.getToken();
        const response = await fetch(`${API_BASE_URL}/admin/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Ошибка загрузки');
        return await response.json();
    }

    async loadUsers() {
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;
        
        try {
            this.allUsers = await this.fetchUsers();
            this.renderUsers(this.allUsers);
            localStorage.setItem('users', JSON.stringify(this.allUsers));
        } catch (error) {
            console.warn('API недоступно, используем localStorage:', error);
            this.allUsers = JSON.parse(localStorage.getItem('users') || '[]');
            this.renderUsers(this.allUsers);
        }
    }

    renderUsers(users) {
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;
        
        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4">Нет пользователей</td></tr>';
            return;
        }
        
        tbody.innerHTML = users.map(user => `
            <tr>
                <td>${user.id || '-'}</td>
                <td>${this.escapeHtml(user.email || '-')}</td>
                <td>${this.escapeHtml(user.company_name || '-')}</td>
                <td>
                    <span class="badge ${this.getRoleBadgeClass(user.role)}">
                        ${this.getRoleName(user.role)}
                    </span>
                </td>
                <td>${user.phone || '-'}</td>
                <td>
                    <span class="badge ${user.status === 'blocked' ? 'bg-danger' : 'bg-success'}">
                        ${user.status === 'blocked' ? 'Заблокирован' : 'Активен'}
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-outline-danger" onclick="adminManager.toggleBlockUser(${user.id})">
                        ${user.status === 'blocked' ? 'Разблокировать' : 'Заблокировать'}
                    </button>
                    <button class="btn btn-sm btn-outline-secondary ms-1" onclick="adminManager.deleteUser(${user.id})">
                        Удалить
                    </button>
                </td>
            </tr>
        `).join('');
    }

    bindUserFilters() {
        const roleFilter = document.getElementById('roleFilter');
        const statusFilter = document.getElementById('statusFilter');
        const searchInput = document.getElementById('searchUser');
        
        const applyFilters = () => {
            let filtered = [...this.allUsers];
            
            const role = roleFilter?.value;
            if (role && role !== 'all') {
                filtered = filtered.filter(u => u.role === role);
            }
            
            const status = statusFilter?.value;
            if (status && status !== 'all') {
                filtered = filtered.filter(u => u.status === status);
            }
            
            const search = searchInput?.value.toLowerCase();
            if (search) {
                filtered = filtered.filter(u => 
                    u.email?.toLowerCase().includes(search) || 
                    u.company_name?.toLowerCase().includes(search)
                );
            }
            
            this.renderUsers(filtered);
        };
        
        if (roleFilter) roleFilter.addEventListener('change', applyFilters);
        if (statusFilter) statusFilter.addEventListener('change', applyFilters);
        if (searchInput) searchInput.addEventListener('input', applyFilters);
    }

    async toggleBlockUser(userId) {
        const user = this.allUsers.find(u => u.id === userId);
        if (!user) return;
        
        const newStatus = user.status === 'blocked' ? 'active' : 'blocked';
        
        try {
            const token = this.getToken();
            await fetch(`${API_BASE_URL}/admin/users/${userId}/block`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ status: newStatus })
            });
            alert(`Пользователь ${newStatus === 'blocked' ? 'заблокирован' : 'разблокирован'}`);
            await this.loadUsers();
        } catch (error) {
            user.status = newStatus;
            localStorage.setItem('users', JSON.stringify(this.allUsers));
            alert(`Сервер недоступен. Изменения сохранены локально.`);
            this.renderUsers(this.allUsers);
        }
    }

    async deleteUser(userId) {
        if (!confirm('Удалить пользователя? Все его объявления также будут удалены.')) return;
        
        try {
            const token = this.getToken();
            await fetch(`${API_BASE_URL}/admin/users/${userId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            alert('Пользователь удалён');
            await this.loadUsers();
        } catch (error) {
            const user = this.allUsers.find(u => u.id === userId);
            const userEmail = user?.email;
            
            this.allUsers = this.allUsers.filter(u => u.id !== userId);
            localStorage.setItem('users', JSON.stringify(this.allUsers));
            
            let cargos = JSON.parse(localStorage.getItem('cargos') || '[]');
            cargos = cargos.filter(c => c.userId !== userId && c.userId !== userEmail);
            localStorage.setItem('cargos', JSON.stringify(cargos));
            
            let vehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
            vehicles = vehicles.filter(v => v.userId !== userId && v.userId !== userEmail);
            localStorage.setItem('vehicles', JSON.stringify(vehicles));
            
            alert('Сервер недоступен. Пользователь удалён локально.');
            this.renderUsers(this.allUsers);
        }
    }

    
    async fetchCargos() {
        const token = this.getToken();
        const response = await fetch(`${API_BASE_URL}/admin/cargos`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Ошибка загрузки');
        return await response.json();
    }

    async loadCargos() {
        const tbody = document.getElementById('cargosTableBody');
        if (!tbody) return;
        
        try {
            this.allCargos = await this.fetchCargos();
            this.renderCargos(this.allCargos);
            localStorage.setItem('cargos', JSON.stringify(this.allCargos));
        } catch (error) {
            console.warn('API недоступно, используем localStorage:', error);
            this.allCargos = JSON.parse(localStorage.getItem('cargos') || '[]');
            this.renderCargos(this.allCargos);
        }
    }

    renderCargos(cargos) {
        const tbody = document.getElementById('cargosTableBody');
        if (!tbody) return;
        
        if (cargos.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4">Нет объявлений о грузах</td></tr>';
            return;
        }
        
        tbody.innerHTML = cargos.map(cargo => `
            <tr>
                <td>${cargo.id}</td>
                <td>${this.escapeHtml(cargo.cargoName || '-')}</td>
                <td>${this.escapeHtml(cargo.fromCity || '?')} → ${this.escapeHtml(cargo.toCity || '?')}</td>
                <td>${cargo.weight || '-'} т</td>
                <td>${cargo.cost || 'договорная'} BYN</td>
                <td>${this.escapeHtml(cargo.userName || cargo.userId || '-')}</td>
                <td>
                    <span class="badge ${cargo.status === 'active' ? 'bg-success' : 'bg-secondary'}">
                        ${cargo.status === 'active' ? 'Активен' : 'Удалён'}
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick="adminManager.deleteCargo(${cargo.id})">Удалить</button>
                </td>
            </tr>
        `).join('');
    }

    bindCargoFilters() {
        const statusFilter = document.getElementById('statusFilter');
        const searchInput = document.getElementById('searchCargo');
        
        const applyFilters = () => {
            let filtered = [...this.allCargos];
            
            const status = statusFilter?.value;
            if (status && status !== 'all') {
                filtered = filtered.filter(c => c.status === status);
            }
            
            const search = searchInput?.value.toLowerCase();
            if (search) {
                filtered = filtered.filter(c => 
                    c.cargoName?.toLowerCase().includes(search) ||
                    `${c.fromCity}→${c.toCity}`.toLowerCase().includes(search)
                );
            }
            
            this.renderCargos(filtered);
        };
        
        if (statusFilter) statusFilter.addEventListener('change', applyFilters);
        if (searchInput) searchInput.addEventListener('input', applyFilters);
    }

    async deleteCargo(cargoId) {
        if (!confirm('Удалить объявление о грузе?')) return;
        
        try {
            const token = this.getToken();
            await fetch(`${API_BASE_URL}/admin/cargos/${cargoId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            alert('Объявление удалено');
            await this.loadCargos();
        } catch (error) {
            this.allCargos = this.allCargos.filter(c => c.id !== cargoId);
            localStorage.setItem('cargos', JSON.stringify(this.allCargos));
            alert('Сервер недоступен. Объявление удалено локально.');
            this.renderCargos(this.allCargos);
        }
    }

    
    async fetchVehicles() {
        const token = this.getToken();
        const response = await fetch(`${API_BASE_URL}/admin/vehicles`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!response.ok) throw new Error('Ошибка загрузки');
        return await response.json();
    }

    async loadVehicles() {
        const tbody = document.getElementById('vehiclesTableBody');
        if (!tbody) return;
        
        try {
            this.allVehicles = await this.fetchVehicles();
            this.renderVehicles(this.allVehicles);
            localStorage.setItem('vehicles', JSON.stringify(this.allVehicles));
        } catch (error) {
            console.warn('API недоступно, используем localStorage:', error);
            this.allVehicles = JSON.parse(localStorage.getItem('vehicles') || '[]');
            this.renderVehicles(this.allVehicles);
        }
    }

    renderVehicles(vehicles) {
        const tbody = document.getElementById('vehiclesTableBody');
        if (!tbody) return;
        
        if (vehicles.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4">Нет объявлений о транспорте</td></tr>';
            return;
        }
        
        tbody.innerHTML = vehicles.map(vehicle => `
            <tr>
                <td>${vehicle.id}</td>
                <td>${vehicle.tonnage || '-'} т</td>
                <td>${this.escapeHtml(vehicle.fromCity || '?')} → ${this.escapeHtml(vehicle.toCity || '?')}</td>
                <td>${this.escapeHtml(vehicle.transportType || vehicle.bodyType || '-')}</td>
                <td>${vehicle.cost || 'договорная'} BYN</td>
                <td>${this.escapeHtml(vehicle.userName || vehicle.userId || '-')}</td>
                <td>
                    <span class="badge ${vehicle.status === 'active' ? 'bg-success' : 'bg-secondary'}">
                        ${vehicle.status === 'active' ? 'Активен' : 'Удалён'}
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick="adminManager.deleteVehicle(${vehicle.id})">Удалить</button>
                </td>
            </tr>
        `).join('');
    }

    bindVehicleFilters() {
        const statusFilter = document.getElementById('statusFilter');
        const searchInput = document.getElementById('searchVehicle');
        
        const applyFilters = () => {
            let filtered = [...this.allVehicles];
            
            const status = statusFilter?.value;
            if (status && status !== 'all') {
                filtered = filtered.filter(v => v.status === status);
            }
            
            const search = searchInput?.value.toLowerCase();
            if (search) {
                filtered = filtered.filter(v => 
                    `${v.fromCity}→${v.toCity}`.toLowerCase().includes(search) ||
                    (v.tonnage && v.tonnage.toString().includes(search))
                );
            }
            
            this.renderVehicles(filtered);
        };
        
        if (statusFilter) statusFilter.addEventListener('change', applyFilters);
        if (searchInput) searchInput.addEventListener('input', applyFilters);
    }

    async deleteVehicle(vehicleId) {
        if (!confirm('Удалить объявление о транспорте?')) return;
        
        try {
            const token = this.getToken();
            await fetch(`${API_BASE_URL}/admin/vehicles/${vehicleId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            alert('Объявление удалено');
            await this.loadVehicles();
        } catch (error) {
            this.allVehicles = this.allVehicles.filter(v => v.id !== vehicleId);
            localStorage.setItem('vehicles', JSON.stringify(this.allVehicles));
            alert('Сервер недоступен. Объявление удалено локально.');
            this.renderVehicles(this.allVehicles);
        }
    }

    
    getRoleBadgeClass(role) {
        const classes = {
            'shipper': 'bg-primary',
            'carrier': 'bg-success',
            'forwarder': 'bg-info',
            'admin': 'bg-danger'
        };
        return classes[role] || 'bg-secondary';
    }

    getRoleName(role) {
        const names = {
            'shipper': 'Грузоотправитель',
            'carrier': 'Перевозчик',
            'forwarder': 'Экспедитор',
            'admin': 'Администратор'
        };
        return names[role] || role;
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

let adminManager = null;
document.addEventListener('DOMContentLoaded', () => {
    adminManager = new AdminManager();
    window.adminManager = adminManager;
});
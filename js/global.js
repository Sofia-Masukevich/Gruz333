(function() {
        const user = localStorage.getItem('user');
        const authButtons = document.getElementById('authButtons');
        const logoutBtn = document.getElementById('logoutBtn');
        
        if (user && authButtons && logoutBtn) {
            // Принудительно скрываем и блокируем
            authButtons.style.cssText = 'display: none !important';
            logoutBtn.style.cssText = 'display: inline-block !important';
            
            // Также удаляем все классы, которые могут влиять
            authButtons.classList.remove('d-flex');
            authButtons.classList.remove('gap-2');
            
            console.log('Кнопки принудительно скрыты');
        }
    })();

(function() {
    const userRaw = localStorage.getItem('user');
    if (!userRaw) return;
    
    const user = JSON.parse(userRaw);
    const role = user.role;
    
    const addCargoLink = document.querySelector('a[href="add-cargo.html"]');
    const addVehicleLink = document.querySelector('a[href="add-vehicle.html"]');
    
    // Сначала показываем обе ссылки (если они есть)
    if (addCargoLink) addCargoLink.style.display = 'inline-block';
    if (addVehicleLink) addVehicleLink.style.display = 'inline-block';
    
    // Потом скрываем в зависимости от роли
    if (role === 'shipper') {
        // Грузоотправитель: скрываем добавление машины
        if (addVehicleLink) addVehicleLink.style.display = 'none';
    } 
    else if (role === 'carrier') {
        // Перевозчик: скрываем добавление груза
        if (addCargoLink) addCargoLink.style.display = 'none';
    } 
    else if (role === 'forwarder') {
        // Экспедитор: только машина (скрываем груз)
        if (addCargoLink) addCargoLink.style.display = 'none';
    }
    // admin ничего не скрываем — всё видно
})();
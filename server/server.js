const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Supabase подключение
const supabaseUrl = 'https://onusozllmisrijnajyff.supabase.co';  // ← замените
const supabaseKey = 'sb_publishable_OidUXgU97pEiBLpzmuK2aw_LyaljLZ1';  // ← замените

const supabase = createClient(supabaseUrl, supabaseKey);

// 🚌 Актуальные перевозки
app.get('/api/transports', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('transports')
            .select('*')
            .order('date', { ascending: false })
            .limit(10);

        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: 'Ошибка загрузки перевозок' });
    }
});

// 👤 Регистрация
app.post('/api/register', async (req, res) => {
    try {
        const { email, password, phone, company_name, role, vehicle_type, license_plate, cargo_types } = req.body;
        
        const { data, error } = await supabase
            .from('users')
            .insert([{
                email, password, phone, company_name, role, vehicle_type, license_plate, cargo_types
            }])
            .select()
            .single();

        if (error) return res.status(400).json({ error: error.message });
        res.json({ message: 'Регистрация успешна', user: data });
    } catch (err) {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

// 🔐 Логин
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        const { data: user } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .single();

        if (!user || user.password !== password) {
            return res.status(401).json({ error: 'Неверный email или пароль' });
        }

        res.json({ message: 'Вход успешен', user: { email: user.email, role: user.role } });
        } catch (err) {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
});

app.listen(3000, () => {
    console.log('🚀 Сервер: http://localhost:3000');
});
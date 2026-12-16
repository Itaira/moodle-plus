const B = 'http://127.0.0.1:4150';
const st = await (await fetch(B + '/api/state')).json();
for (const p of st.user.dayPlans.filter((p) => p.title === 'ריצה בפארק')) await fetch(`${B}/api/dayPlans/${p.id}`, { method: 'DELETE', headers: { 'x-mo': '1' } });
console.log('dayPlans:', (await (await fetch(B + '/api/state')).json()).user.dayPlans.map((p) => p.title).join(', '));

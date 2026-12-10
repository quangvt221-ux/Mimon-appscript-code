window.MinimonVercel = {
  call: async function (fn, args) {
    args = args || [];
    if (fn === 'register' || fn === 'login' || fn === 'logout') {
      var body = fn === 'logout' ? { action: 'logout' } : { action: fn, id: args[0], password: args[1], name: args[2] };
      var auth = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return auth.json();
    }
    var response = await fetch('/api/call', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn: fn, args: args }) });
    return response.json();
  }
};

const Funcionario = require('../models/Funcionario');

module.exports = {
  login: async (req, res, next) => {
    try {
      const { cod_funcionario, clave_funcionario } = req.body;
      if (!cod_funcionario || !clave_funcionario) return res.status(400).json({ error: 'Credenciales incompletas' });

      const funcionario = await Funcionario.findByCodigo(cod_funcionario);
      if (!funcionario) return res.status(401).json({ error: 'Código o clave incorrectos' });

      const ok = await Funcionario.verifyPassword(funcionario, clave_funcionario);
      if (!ok) return res.status(401).json({ error: 'Código o clave incorrectos' });

      req.session.user = {
        id_funcionario: funcionario.id_funcionario,
        id_usuario: funcionario.id_usuario,
        cod_funcionario: funcionario.cod_funcionario,
        nombre_usuario: funcionario.nombre_usuario,
        rol: funcionario.tipo_usuario,
        id_empleado: funcionario.id_empleado || null,
        id_dependencia: funcionario.id_dependencia || null,
        nombre_dependencia: funcionario.nombre_dependencia || null
      };
      console.log("Usuario en sesión después de login:", req.session.user); 
      res.json({ message: 'Autenticado', user: req.session.user });
    } catch (e) { next(e); }
  },

  logout: (req, res) => {
    req.session.destroy(() => res.json({ message: 'Sesión finalizada' }));
  },

  me: (req, res) => {
    // Return null instead of 401 to avoid console noise on public pages
    res.json(req.session.user || null);
  }
};

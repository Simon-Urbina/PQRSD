-- ===============================
--  PQRSD | IdeaPro - Esquema SQL
-- ===============================

-- Extensiones (tolerante a permisos limitados)
DO $$
BEGIN
  BEGIN
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'No se pudo crear la extensión uuid-ossp (permiso requerido). Continuando. Detalle: %', SQLERRM;
  END;
END$$;

-- ===== Tipos (ENUMs)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_identificacion') THEN
    CREATE TYPE tipo_identificacion AS ENUM ('C.C','C.E','NIT','Pasaporte');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_pqrsd') THEN
    CREATE TYPE estado_pqrsd AS ENUM ('Recibido','Respondido','Vencido');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_usuario') THEN
    CREATE TYPE tipo_usuario AS ENUM ('Cliente','Empleado','Administrador');
  END IF;
END$$;

-- ===== Catálogo: tipos de identificación
CREATE TABLE IF NOT EXISTS identificacion (
  id_identificacion SERIAL PRIMARY KEY,
  nombre_identificacion tipo_identificacion NOT NULL UNIQUE
);

INSERT INTO identificacion (nombre_identificacion) VALUES
('C.C'),('C.E'),('NIT'),('Pasaporte')
ON CONFLICT DO NOTHING;

-- ===== Catálogo: tipos de PQRSD
CREATE TABLE IF NOT EXISTS tipo (
  id_tipo SERIAL PRIMARY KEY,
  nombre_tipo VARCHAR(50) NOT NULL UNIQUE,
  num_dias_respuesta INTEGER NOT NULL
);

INSERT INTO tipo (nombre_tipo,num_dias_respuesta) VALUES
('Petición',15),('Queja',15),('Reclamo',15),
('Sugerencia',30),('Denuncia',30),('Otro',15)
ON CONFLICT DO NOTHING;

-- ===== Usuarios base
CREATE TABLE IF NOT EXISTS usuario (
  id_usuario SERIAL PRIMARY KEY,
  nombre_usuario VARCHAR(100) NOT NULL,
  tipo_identificacion_id INTEGER REFERENCES identificacion(id_identificacion),
  numero_identificacion VARCHAR(50) UNIQUE,         -- puede ser NULL (anónimo no usa)
  email_usuario VARCHAR(120) UNIQUE,                -- puede ser NULL (jurídica podría usar del contacto)
  telefono_usuario VARCHAR(30),
  tipo_usuario tipo_usuario NOT NULL,
  fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  activo BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_usuario_identificacion ON usuario(numero_identificacion);
CREATE INDEX IF NOT EXISTS idx_usuario_email          ON usuario(email_usuario);

-- ===== Clientes (extienden usuario)
-- NOTA: tu código inserta 'natural' / 'juridica' (minúsculas) -> CHECK acorde
CREATE TABLE IF NOT EXISTS cliente (
  id_cliente SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  tipo_persona TEXT NOT NULL,
  fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT cliente_tipo_persona_check CHECK (LOWER(tipo_persona) IN ('natural','juridica'))
);

CREATE INDEX IF NOT EXISTS idx_cliente_usuario ON cliente(id_usuario);

-- ===== Funcionarios / Empleados / Administradores
CREATE TABLE IF NOT EXISTS funcionario (
  id_funcionario SERIAL PRIMARY KEY,
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  cod_funcionario VARCHAR(40) NOT NULL UNIQUE,
  clave_funcionario VARCHAR(255) NOT NULL,  -- ideal: bcrypt
  fecha_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ultimo_acceso TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dependencia (
  id_dependencia SERIAL PRIMARY KEY,
  nombre_dependencia VARCHAR(120) NOT NULL UNIQUE
);

INSERT INTO dependencia (nombre_dependencia) VALUES
('Atención al Ciudadano'),('Talento Humano'),('Sistemas'),
('Planeación'),('Jurídica'),('Financiera')
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS empleado (
  id_empleado SERIAL PRIMARY KEY,
  id_funcionario INTEGER NOT NULL REFERENCES funcionario(id_funcionario) ON DELETE CASCADE,
  id_dependencia INTEGER REFERENCES dependencia(id_dependencia),
  departamento VARCHAR(100),
  cargo VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS administrador (
  id_administrador SERIAL PRIMARY KEY,
  id_funcionario INTEGER NOT NULL REFERENCES funcionario(id_funcionario) ON DELETE CASCADE,
  nivel_acceso INTEGER DEFAULT 1,
  permisos_especiales TEXT[]
);

-- ===== PQRSD
-- Incluye snapshot para consulta pública y soporta ANÓNIMO (id_cliente NULL)
CREATE TABLE IF NOT EXISTS pqrsd (
  id_pqrsd SERIAL PRIMARY KEY,
  id_cliente INTEGER REFERENCES cliente(id_cliente),
  id_tipo INTEGER NOT NULL REFERENCES tipo(id_tipo),
  descripcion_pqrsd TEXT NOT NULL,
  fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  fecha_vencimiento TIMESTAMP,
  estado_pqrsd estado_pqrsd DEFAULT 'Recibido',
  numero_radicado VARCHAR(20) UNIQUE,
  archivo_adjunto TEXT,
  prioridad INTEGER DEFAULT 1, -- 1=Normal,2=Alta,3=Urgente
  fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  id_dependencia INTEGER REFERENCES dependencia(id_dependencia),

  -- ===== SNAPSHOT (para públicos y anónimos)
  solicitante_tipo TEXT, -- 'Anonimo' | 'Natural' | 'Juridica' (como lo arma tu normTipoPersona)
  solicitante_nombre TEXT,
  solicitante_email TEXT,
  solicitante_telefono TEXT,
  solicitante_tipo_identificacion tipo_identificacion,
  solicitante_numero_identificacion TEXT,

  -- Solo jurídica
  razon_social TEXT,
  nit TEXT
);

CREATE INDEX IF NOT EXISTS idx_pqrsd_cliente          ON pqrsd(id_cliente);
CREATE INDEX IF NOT EXISTS idx_pqrsd_tipo             ON pqrsd(id_tipo);
CREATE INDEX IF NOT EXISTS idx_pqrsd_estado           ON pqrsd(estado_pqrsd);
CREATE INDEX IF NOT EXISTS idx_pqrsd_fecha_creacion   ON pqrsd(fecha_creacion);
CREATE INDEX IF NOT EXISTS idx_pqrsd_fecha_venc       ON pqrsd(fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_pqrsd_num_radicado     ON pqrsd(numero_radicado);
CREATE INDEX IF NOT EXISTS idx_pqrsd_dependencia      ON pqrsd(id_dependencia);

-- ===== Respuestas
CREATE TABLE IF NOT EXISTS respuesta (
  id_respuesta SERIAL PRIMARY KEY,
  id_pqrsd INTEGER NOT NULL REFERENCES pqrsd(id_pqrsd) ON DELETE CASCADE,
  id_funcionario INTEGER NOT NULL REFERENCES funcionario(id_funcionario),
  descripcion_respuesta TEXT NOT NULL,
  fecha_respuesta TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  archivo_adjunto TEXT,
  es_respuesta_final BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_respuesta_pqrsd      ON respuesta(id_pqrsd);
CREATE INDEX IF NOT EXISTS idx_respuesta_funcionario ON respuesta(id_funcionario);

-- ===== Funciones de apoyo

-- Cálculo de fecha de vencimiento en días hábiles
CREATE OR REPLACE FUNCTION calcular_fecha_vencimiento(fecha_inicio TIMESTAMP, dias_habiles INTEGER)
RETURNS TIMESTAMP AS $$
DECLARE
  dias_agregados INTEGER := 0;
  f TIMESTAMP := COALESCE(fecha_inicio, CURRENT_TIMESTAMP);
BEGIN
  WHILE dias_agregados < dias_habiles LOOP
    f := f + INTERVAL '1 day';
    IF EXTRACT(DOW FROM f) NOT IN (0,6) THEN
      dias_agregados := dias_agregados + 1;
    END IF;
  END LOOP;
  RETURN f;
END;
$$ LANGUAGE plpgsql;

-- Generación de número de radicado AAAAYYYYYY (año + 6 dígitos)
CREATE OR REPLACE FUNCTION generar_numero_radicado()
RETURNS VARCHAR AS $$
DECLARE
  y VARCHAR(4) := EXTRACT(YEAR FROM CURRENT_DATE)::VARCHAR;
  consecutivo INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(p.numero_radicado FROM 5) AS INTEGER)), 0) + 1
  INTO consecutivo
  FROM pqrsd p
  WHERE p.numero_radicado LIKE y || '%';

  RETURN y || LPAD(consecutivo::VARCHAR, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- Trigger BEFORE INSERT: set radicado y vencimiento
CREATE OR REPLACE FUNCTION trigger_pqrsd_before_insert()
RETURNS TRIGGER AS $$
DECLARE dias INTEGER;
BEGIN
  NEW.fecha_creacion := COALESCE(NEW.fecha_creacion, CURRENT_TIMESTAMP);

  IF NEW.numero_radicado IS NULL OR NEW.numero_radicado = '' THEN
    NEW.numero_radicado := generar_numero_radicado();
  END IF;

  SELECT t.num_dias_respuesta INTO dias FROM tipo t WHERE t.id_tipo = NEW.id_tipo;
  IF dias IS NOT NULL THEN
    NEW.fecha_vencimiento := calcular_fecha_vencimiento(NEW.fecha_creacion, dias);
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS pqrsd_before_insert ON pqrsd;
CREATE TRIGGER pqrsd_before_insert
  BEFORE INSERT ON pqrsd
  FOR EACH ROW
  EXECUTE FUNCTION trigger_pqrsd_before_insert();

-- Trigger AFTER INSERT en respuesta: marcar Respondido si es final
CREATE OR REPLACE FUNCTION trigger_respuesta_after_insert()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.es_respuesta_final THEN
    UPDATE pqrsd
    SET estado_pqrsd = 'Respondido',
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE id_pqrsd = NEW.id_pqrsd;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS respuesta_after_insert ON respuesta;
CREATE TRIGGER respuesta_after_insert
  AFTER INSERT ON respuesta
  FOR EACH ROW
  EXECUTE FUNCTION trigger_respuesta_after_insert();

-- ===== Vistas (para tu frontend y controladores)

-- Vista base con LEFT JOIN para soportar ANÓNIMOS (id_cliente NULL)
CREATE OR REPLACE VIEW vista_pqrsd_completa AS
SELECT
  p.id_pqrsd,
  p.numero_radicado,
  p.descripcion_pqrsd,
  p.fecha_creacion,
  p.fecha_vencimiento,
  p.estado_pqrsd,
  p.prioridad,
  t.nombre_tipo,
  t.num_dias_respuesta,
  -- Cliente/Usuario (si existe)
  u.nombre_usuario AS cliente_nombre,
  u.email_usuario AS cliente_email,
  u.telefono_usuario AS cliente_telefono,
  i.nombre_identificacion AS tipo_identificacion,
  u.numero_identificacion,
  -- Dependencia (nombre)
  d.nombre_dependencia,
  -- Snapshot (si no hay cliente/usuario)
  p.solicitante_tipo,
  p.solicitante_nombre,
  p.solicitante_email,
  p.solicitante_telefono,
  p.solicitante_tipo_identificacion AS solicitante_tipo_ident_literal,
  p.solicitante_numero_identificacion,
  p.razon_social,
  p.nit,
  -- Estado actual (marca vencidos)
  CASE
    WHEN p.fecha_vencimiento < CURRENT_TIMESTAMP AND p.estado_pqrsd = 'Recibido'
      THEN 'Vencido'
    ELSE p.estado_pqrsd::text
  END AS estado_actual,
  -- FK crudas por si las necesitas
  p.id_cliente,
  p.id_tipo,
  p.id_dependencia
FROM pqrsd p
JOIN tipo t               ON p.id_tipo = t.id_tipo
LEFT JOIN cliente c       ON p.id_cliente = c.id_cliente
LEFT JOIN usuario u       ON c.id_usuario = u.id_usuario
LEFT JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion
LEFT JOIN dependencia d   ON p.id_dependencia = d.id_dependencia;

-- Vista de respuestas
CREATE OR REPLACE VIEW vista_respuestas_completa AS
SELECT
  r.id_respuesta,
  r.id_pqrsd,
  r.descripcion_respuesta,
  r.fecha_respuesta,
  r.es_respuesta_final,
  p.numero_radicado,
  uf.nombre_usuario AS funcionario_nombre,
  f.cod_funcionario,
  uf.tipo_usuario AS tipo_funcionario
FROM respuesta r
JOIN pqrsd p       ON r.id_pqrsd = p.id_pqrsd
JOIN funcionario f ON r.id_funcionario = f.id_funcionario
JOIN usuario uf    ON f.id_usuario = uf.id_usuario;

-- ===== Usuario administrador de ejemplo (DEV)
-- (clave en texto plano solo para desarrollo; usa bcrypt en producción)
WITH ins_u AS (
  INSERT INTO usuario (nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario)
  SELECT 'Administrador Sistema',
         (SELECT id_identificacion FROM identificacion WHERE nombre_identificacion='C.C' LIMIT 1),
         '12345678',
         'admin@ideapro.com.co',
         '3001234567',
         'Administrador'
  WHERE NOT EXISTS (SELECT 1 FROM usuario WHERE email_usuario='admin@ideapro.com.co')
  RETURNING id_usuario
), ins_f AS (
  INSERT INTO funcionario (id_usuario, cod_funcionario, clave_funcionario)
  SELECT id_usuario, 'ADMIN001', 'admin123' FROM ins_u
  RETURNING id_funcionario
)
INSERT INTO administrador (id_funcionario, nivel_acceso, permisos_especiales)
SELECT id_funcionario, 3, ARRAY['crear_usuarios','eliminar_usuarios','ver_reportes','configurar_sistema']
FROM ins_f
ON CONFLICT DO NOTHING;

-- ===== Permisos para rol de aplicación
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'user_node') THEN
    CREATE ROLE user_node LOGIN PASSWORD '123456';
  END IF;
END$$;

-- Concede CONNECT a la base actual (evita hardcodear el nombre de la BD)
DO $$
DECLARE dbname name := current_database();
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO user_node', dbname);
END$$;

GRANT USAGE   ON SCHEMA public TO user_node;

GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES    IN SCHEMA public TO user_node;
GRANT USAGE,SELECT,UPDATE         ON ALL SEQUENCES IN SCHEMA public TO user_node;

-- Dar EXECUTE sobre funciones actuales
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT n.nspname AS schemaname, p.proname AS funcname,
           pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO user_node', r.funcname, r.args);
  END LOOP;
END$$;

-- Default privileges futuros (aplican a objetos creados por el rol que ejecuta este script)
DO $$
BEGIN
  EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO user_node', current_user);
  EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO user_node', current_user);
  EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO user_node', current_user);
END$$;

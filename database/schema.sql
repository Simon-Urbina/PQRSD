-- PQRSD Management System Database Schema for IdeaPro
-- PostgreSQL Database

-- Create database (run this separately)
-- CREATE DATABASE pqrsd_ideapro;

-- Connect to the database and run the following:

-- Extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enum for identification types
CREATE TYPE tipo_identificacion AS ENUM ('C.C', 'C.E', 'NIT', 'Pasaporte');

-- Enum for PQRSD status
CREATE TYPE estado_pqrsd AS ENUM ('Recibido', 'Respondido', 'Vencido');

-- Enum for user roles
CREATE TYPE tipo_usuario AS ENUM ('Cliente', 'Empleado', 'Administrador');

-- Table: Identificacion
CREATE TABLE identificacion (
    id_identificacion SERIAL PRIMARY KEY,
    nombre_identificacion tipo_identificacion NOT NULL UNIQUE
);

-- Insert identification types
INSERT INTO identificacion (nombre_identificacion) VALUES 
('C.C'), ('C.E'), ('NIT'), ('Pasaporte');

-- Table: Tipo (PQRSD Types)
CREATE TABLE tipo (
    id_tipo SERIAL PRIMARY KEY,
    nombre_tipo VARCHAR(50) NOT NULL UNIQUE,
    num_dias_respuesta INTEGER NOT NULL
);

-- Insert PQRSD types with response days according to Colombian law
INSERT INTO tipo (nombre_tipo, num_dias_respuesta) VALUES 
('Petición', 15),
('Queja', 15),
('Reclamo', 15),
('Sugerencia', 30),
('Denuncia', 30),
('Otro', 15);

-- Table: Usuario (Base user table)
CREATE TABLE usuario (
    id_usuario SERIAL PRIMARY KEY,
    nombre_usuario VARCHAR(100) NOT NULL,
    tipo_identificacion_id INTEGER REFERENCES identificacion(id_identificacion),
    numero_identificacion VARCHAR(20) NOT NULL UNIQUE,
    email_usuario VARCHAR(100) NOT NULL UNIQUE,
    telefono_usuario VARCHAR(20),
    tipo_usuario tipo_usuario NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    activo BOOLEAN DEFAULT TRUE
);

-- Table: Cliente (extends Usuario)
CREATE TABLE cliente (
    id_cliente SERIAL PRIMARY KEY,
    id_usuario INTEGER REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table: Funcionario (extends Usuario)
CREATE TABLE funcionario (
    id_funcionario SERIAL PRIMARY KEY,
    id_usuario INTEGER REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    cod_funcionario VARCHAR(20) NOT NULL UNIQUE,
    clave_funcionario VARCHAR(255) NOT NULL, -- bcrypt hashed password
    fecha_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ultimo_acceso TIMESTAMP
);

-- Table: Empleado (extends Funcionario)
CREATE TABLE empleado (
    id_empleado SERIAL PRIMARY KEY,
    id_funcionario INTEGER REFERENCES funcionario(id_funcionario) ON DELETE CASCADE,
    departamento VARCHAR(100),
    cargo VARCHAR(100)
);

-- Table: Administrador (extends Funcionario)
CREATE TABLE administrador (
    id_administrador SERIAL PRIMARY KEY,
    id_funcionario INTEGER REFERENCES funcionario(id_funcionario) ON DELETE CASCADE,
    nivel_acceso INTEGER DEFAULT 1,
    permisos_especiales TEXT[]
);

-- Dependencia catalog (moved earlier to satisfy FK)
CREATE TABLE IF NOT EXISTS dependencia (
    id_dependencia SERIAL PRIMARY KEY,
    nombre_dependencia VARCHAR(100) NOT NULL UNIQUE
);

-- Seed dependencias
INSERT INTO dependencia (nombre_dependencia) VALUES 
('Atención al Ciudadano'),
('Talento Humano'),
('Sistemas'),
('Planeación'),
('Jurídica'),
('Financiera')
ON CONFLICT DO NOTHING;

-- Table: PQRSD
CREATE TABLE pqrsd (
    id_pqrsd SERIAL PRIMARY KEY,
    id_cliente INTEGER REFERENCES cliente(id_cliente),
    id_tipo INTEGER REFERENCES tipo(id_tipo),
    descripcion_pqrsd TEXT NOT NULL,
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_vencimiento TIMESTAMP NOT NULL,
    estado_pqrsd estado_pqrsd DEFAULT 'Recibido',
    numero_radicado VARCHAR(20) UNIQUE,
    archivo_adjunto VARCHAR(255),
    prioridad INTEGER DEFAULT 1, -- 1=Normal, 2=Alta, 3=Urgente
    fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    id_dependencia INTEGER REFERENCES dependencia(id_dependencia)
);

-- Table: Respuesta
CREATE TABLE respuesta (
    id_respuesta SERIAL PRIMARY KEY,
    id_pqrsd INTEGER REFERENCES pqrsd(id_pqrsd),
    id_funcionario INTEGER REFERENCES funcionario(id_funcionario),
    descripcion_respuesta TEXT NOT NULL,
    fecha_respuesta TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    archivo_adjunto VARCHAR(255),
    es_respuesta_final BOOLEAN DEFAULT TRUE
);

-- Function to calculate expiration date based on business days
CREATE OR REPLACE FUNCTION calcular_fecha_vencimiento(fecha_inicio TIMESTAMP, dias_habiles INTEGER)
RETURNS TIMESTAMP AS $$
DECLARE
    fecha_resultado TIMESTAMP;
    dias_agregados INTEGER := 0;
    fecha_actual TIMESTAMP := COALESCE(fecha_inicio, CURRENT_TIMESTAMP);
BEGIN
    WHILE dias_agregados < dias_habiles LOOP
        fecha_actual := fecha_actual + INTERVAL '1 day';
        -- Skip weekends (Saturday = 6, Sunday = 0)
        IF EXTRACT(DOW FROM fecha_actual) NOT IN (0, 6) THEN
            dias_agregados := dias_agregados + 1;
        END IF;
    END LOOP;
    RETURN fecha_actual;
END;
$$ LANGUAGE plpgsql;

-- Function to generate radicado number
CREATE OR REPLACE FUNCTION generar_numero_radicado()
RETURNS VARCHAR AS $$
DECLARE
    year_actual VARCHAR(4);
    consecutivo INTEGER;
    numero_radicado VARCHAR(20);
BEGIN
    year_actual := EXTRACT(YEAR FROM CURRENT_DATE)::VARCHAR;
    
    -- Get next consecutive number for current year
    SELECT COALESCE(MAX(CAST(SUBSTRING(p.numero_radicado FROM 5) AS INTEGER)), 0) + 1
    INTO consecutivo
    FROM pqrsd p
    WHERE p.numero_radicado LIKE year_actual || '%';
    
    numero_radicado := year_actual || LPAD(consecutivo::VARCHAR, 6, '0');
    RETURN numero_radicado;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-calculate expiration date and generate radicado
CREATE OR REPLACE FUNCTION trigger_pqrsd_before_insert()
RETURNS TRIGGER AS $$
BEGIN
    -- Ensure creation timestamp is set
    NEW.fecha_creacion := COALESCE(NEW.fecha_creacion, CURRENT_TIMESTAMP);

    -- Generate radicado number
    NEW.numero_radicado := generar_numero_radicado();

    -- Calculate expiration date
    SELECT calcular_fecha_vencimiento(NEW.fecha_creacion, t.num_dias_respuesta)
    INTO NEW.fecha_vencimiento
    FROM tipo t
    WHERE t.id_tipo = NEW.id_tipo;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER pqrsd_before_insert
    BEFORE INSERT ON pqrsd
    FOR EACH ROW
    EXECUTE FUNCTION trigger_pqrsd_before_insert();

-- Trigger to update PQRSD status when response is added
CREATE OR REPLACE FUNCTION trigger_respuesta_after_insert()
RETURNS TRIGGER AS $$
BEGIN
    -- Update PQRSD status to 'Respondido' when a final response is added
    IF NEW.es_respuesta_final THEN
        UPDATE pqrsd 
        SET estado_pqrsd = 'Respondido',
            fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id_pqrsd = NEW.id_pqrsd;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER respuesta_after_insert
    AFTER INSERT ON respuesta
    FOR EACH ROW
    EXECUTE FUNCTION trigger_respuesta_after_insert();

-- Function to update expired PQRSD
CREATE OR REPLACE FUNCTION actualizar_pqrsd_vencidos()
RETURNS INTEGER AS $$
DECLARE
    registros_actualizados INTEGER;
BEGIN
    UPDATE pqrsd 
    SET estado_pqrsd = 'Vencido',
        fecha_actualizacion = CURRENT_TIMESTAMP
    WHERE fecha_vencimiento < CURRENT_TIMESTAMP 
    AND estado_pqrsd = 'Recibido';
    
    GET DIAGNOSTICS registros_actualizados = ROW_COUNT;
    RETURN registros_actualizados;
END;
$$ LANGUAGE plpgsql;

-- Indexes for better performance
CREATE INDEX idx_pqrsd_cliente ON pqrsd(id_cliente);
CREATE INDEX idx_pqrsd_tipo ON pqrsd(id_tipo);
CREATE INDEX idx_pqrsd_estado ON pqrsd(estado_pqrsd);
CREATE INDEX idx_pqrsd_fecha_creacion ON pqrsd(fecha_creacion);
CREATE INDEX idx_pqrsd_fecha_vencimiento ON pqrsd(fecha_vencimiento);
CREATE INDEX idx_pqrsd_numero_radicado ON pqrsd(numero_radicado);
CREATE INDEX idx_respuesta_pqrsd ON respuesta(id_pqrsd);
CREATE INDEX idx_respuesta_funcionario ON respuesta(id_funcionario);
CREATE INDEX idx_usuario_email ON usuario(email_usuario);
CREATE INDEX idx_usuario_identificacion ON usuario(numero_identificacion);
CREATE INDEX idx_funcionario_codigo ON funcionario(cod_funcionario);

-- Views for easier data access
CREATE VIEW vista_pqrsd_completa AS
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
    u.nombre_usuario as cliente_nombre,
    u.email_usuario as cliente_email,
    u.telefono_usuario as cliente_telefono,
    i.nombre_identificacion as tipo_identificacion,
    u.numero_identificacion,
    CASE 
        WHEN p.fecha_vencimiento < CURRENT_TIMESTAMP AND p.estado_pqrsd = 'Recibido' THEN 'Vencido'
        ELSE p.estado_pqrsd::text
    END as estado_actual
FROM pqrsd p
JOIN cliente c ON p.id_cliente = c.id_cliente
JOIN usuario u ON c.id_usuario = u.id_usuario
JOIN tipo t ON p.id_tipo = t.id_tipo
JOIN identificacion i ON u.tipo_identificacion_id = i.id_identificacion;

CREATE VIEW vista_respuestas_completa AS
SELECT 
    r.id_respuesta,
    r.id_pqrsd,
    r.descripcion_respuesta,
    r.fecha_respuesta,
    r.es_respuesta_final,
    p.numero_radicado,
    uf.nombre_usuario as funcionario_nombre,
    f.cod_funcionario,
    uf.tipo_usuario as tipo_funcionario
FROM respuesta r
JOIN pqrsd p ON r.id_pqrsd = p.id_pqrsd
JOIN funcionario f ON r.id_funcionario = f.id_funcionario
JOIN usuario uf ON f.id_usuario = uf.id_usuario;

-- Link PQRSD and Empleado to dependencia
ALTER TABLE pqrsd ADD COLUMN IF NOT EXISTS id_dependencia INTEGER REFERENCES dependencia(id_dependencia);
ALTER TABLE empleado ADD COLUMN IF NOT EXISTS id_dependencia INTEGER REFERENCES dependencia(id_dependencia);

-- Insert default admin user (password: admin123, stored as PLAINTEXT for development)
-- Note: In production, change this password immediately and migrate to bcrypt
WITH inserted_user AS (
  INSERT INTO usuario (nombre_usuario, tipo_identificacion_id, numero_identificacion, email_usuario, telefono_usuario, tipo_usuario)
  VALUES (
    'Administrador Sistema',
    (SELECT id_identificacion FROM identificacion WHERE nombre_identificacion = 'C.C' LIMIT 1),
    '12345678',
    'admin@ideapro.com.co',
    '3001234567',
    'Administrador'
  ) RETURNING id_usuario
), inserted_func AS (
  INSERT INTO funcionario (id_usuario, cod_funcionario, clave_funcionario)
  SELECT id_usuario, 'ADMIN001', 'admin123' FROM inserted_user
  RETURNING id_funcionario
)
INSERT INTO administrador (id_funcionario, nivel_acceso, permisos_especiales)
SELECT id_funcionario, 3, ARRAY['crear_usuarios', 'eliminar_usuarios', 'ver_reportes', 'configurar_sistema']
FROM inserted_func;

-- Grant permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;

-- Application role and grants (moved from grants_user_node.sql)
-- Create application role 'user_node' if it does not exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'user_node') THEN
    CREATE ROLE user_node LOGIN PASSWORD '123456';
  END IF;
END$$;

-- Ensure connection and schema usage
GRANT CONNECT ON DATABASE pqrsd_ideapro TO user_node;
GRANT USAGE ON SCHEMA public TO user_node;

-- Grant table and sequence privileges
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO user_node;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO user_node;

-- Allow execution of functions in public schema
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT n.nspname as schemaname, p.proname as funcname,
                  pg_get_function_identity_arguments(p.oid) as args
           FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public'
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO user_node', r.funcname, r.args);
  END LOOP;
END$$;

-- Grant usage on ENUM types if needed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_identificacion') THEN
    EXECUTE 'GRANT USAGE ON TYPE tipo_identificacion TO user_node';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_pqrsd') THEN
    EXECUTE 'GRANT USAGE ON TYPE estado_pqrsd TO user_node';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_usuario') THEN
    EXECUTE 'GRANT USAGE ON TYPE tipo_usuario TO user_node';
  END IF;
END$$;

-- Default privileges for future objects created by 'postgres'
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO user_node';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO user_node';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO user_node';
  END IF;
END$$;

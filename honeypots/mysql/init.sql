CREATE DATABASE IF NOT EXISTS proveedor_demo;
USE proveedor_demo;

CREATE TABLE IF NOT EXISTS proveedores (
  id INT PRIMARY KEY,
  empresa VARCHAR(120) NOT NULL,
  contacto VARCHAR(120) NOT NULL,
  correo VARCHAR(180) NOT NULL,
  estado VARCHAR(24) NOT NULL
);

INSERT INTO proveedores (id, empresa, contacto, correo, estado) VALUES
  (101, 'Andes Suministros Ficticios', 'Lucia Mena', 'lucia.mena@example.invalid', 'activo'),
  (102, 'Nube Central Demo', 'Marco Solis', 'marco.solis@example.invalid', 'revision'),
  (103, 'Logistica Sierra Lab', 'Paula Arias', 'paula.arias@example.invalid', 'activo')
ON DUPLICATE KEY UPDATE empresa=VALUES(empresa);

CREATE USER IF NOT EXISTS 'consultor_demo'@'%' IDENTIFIED BY 'DeceptionNet-Lab-Only-2026!';
GRANT SELECT ON proveedor_demo.* TO 'consultor_demo'@'%';

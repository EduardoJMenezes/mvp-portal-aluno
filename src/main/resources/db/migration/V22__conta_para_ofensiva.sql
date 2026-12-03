-- Gamificação (etapa 4): a ofensiva semanal conta só o que o professor marcar. A marca é do
-- sub-módulo ("Aulas" e "Questões da apostila" contam, "Revisão por assunto" não), e nasce
-- desligada: nada entra na meta da semana sem alguém dizer que entra.
ALTER TABLE submodules ADD COLUMN conta_para_ofensiva boolean NOT NULL DEFAULT false;

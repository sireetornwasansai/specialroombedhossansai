-- ปิดช่องโหว่: app_role() เป็น null (ไม่ได้ล็อกอิน/บัญชีรออนุมัติ) ทำให้เงื่อนไข "not in" ไม่ทำงาน
do $$ declare f record; d text; begin
  for f in select oid, oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and prosrc ~ 'app_role\(\) not in' loop
    select pg_get_functiondef(f.oid) into d;
    execute regexp_replace(d, '(?<!coalesce\()app_role\(\) not in', 'coalesce(app_role(),'''') not in', 'g');
  end loop;
  -- ฟังก์ชันเจ้าหน้าที่/แอดมิน เรียกได้เฉพาะผู้ล็อกอิน
  for f in select oid, oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace
      and (proname ~ '^(staff|admin)_' or proname='log_event') and has_function_privilege('authenticated', oid, 'execute') loop
    execute format('grant execute on function %s to authenticated', f.sig);
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
-- admin_clear_demo ไม่มีการตรวจสิทธิ ให้เรียกผ่าน admin_clear_demo_v2 เท่านั้น
revoke execute on function admin_clear_demo() from public, anon, authenticated;

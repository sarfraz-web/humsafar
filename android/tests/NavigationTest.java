package in.humsafar.carpool;
public final class NavigationTest {
    public static void main(String[] args) {
        String origin="http://127.0.0.1:3000";
        assert Navigation.target(origin,origin+"/dashboard/driver")==Navigation.Target.APP;
        assert Navigation.target(origin,"https://www.google.com/maps")==Navigation.Target.EXTERNAL;
        for (String url:new String[]{"file:///tmp/foo","javascript:alert(1)","http://127.0.0.1:8000","https://foo@host.test","intent://ride","not a url"})
            assert Navigation.target(origin,url)==Navigation.Target.BLOCK;
        String secure = "https://rides.example.test";
        assert Navigation.target(secure,secure+"/inbox")==Navigation.Target.APP;
        assert Navigation.target(secure,"http://rides.example.test/")==Navigation.Target.BLOCK;
        assert Navigation.target(secure,secure+".example.test/")!=Navigation.Target.APP;
        assert Navigation.target(secure,secure+":9443/")!=Navigation.Target.APP;
        System.out.println("Navigation checks passed");
    }
}

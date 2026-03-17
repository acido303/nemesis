package com.acido303.nemesis;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.concurrent.TimeUnit;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // Assets (images, audio) — cache for 30 days
        registry.addResourceHandler("/assets/**", "/music/**", "/sound/**")
                .addResourceLocations("classpath:/resources/assets/",
                                      "classpath:/resources/music/",
                                      "classpath:/resources/sound/")
                .setCacheControl(CacheControl.maxAge(30, TimeUnit.DAYS));

        // Game code and styles — always revalidate
        registry.addResourceHandler("/*.js", "/*.css", "/*.html")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.noCache().mustRevalidate());
    }
}

#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Character.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/HUD.h"
#include "Dom/JsonObject.h"
#include "SpaceTestGame.generated.h"

class UCameraComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UStaticMesh;
class UHierarchicalInstancedStaticMeshComponent;
class UStaticMeshComponent;
class UDirectionalLightComponent;
class USkyLightComponent;
class UPointLightComponent;
class UAudioComponent;
class UInstancedStaticMeshComponent;
class UExponentialHeightFogComponent;

UCLASS()
class SPACETEST_API ASpaceTestExplorer : public ACharacter {
 GENERATED_BODY()
public:
 ASpaceTestExplorer();
 UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> Camera;
 UPROPERTY(VisibleAnywhere) TObjectPtr<UPointLightComponent> Lantern;
};

UCLASS()
class SPACETEST_API ASpaceTestWorld : public AActor {
 GENERATED_BODY()
public:
 ASpaceTestWorld();
 bool Setup(bool bSurface);
 virtual void Tick(float DeltaSeconds) override;
 void SetHour(float Hour);
 void Interact(ASpaceTestExplorer* Player);
 void ToggleLantern(ASpaceTestExplorer* Player);
 void SelectBody(int32 Delta);
 void SetOrbitLook(const FVector2D& Delta,float Zoom);
 void UpdateOrbitCamera(ASpaceTestExplorer* Player);
 void TogglePause(){bPaused=!bPaused;}
 void CycleRate();
 int32 WeatherMode=0;
 void CycleWeather();
 void ChangeHour(float Delta){SetHour(FMath::Fmod(Hour+Delta+24.f,24.f));}
 FVector SpawnPoint = FVector(10800,-20500,18500);
 float Hour=10.5f,OrbitRate=1.f,Pitch=18.f,Yaw=38.f,ZoomFactor=3.6f;
 bool bPaused=false,bSurfaceWorld=false,bRiding=false,bLantern=false;
 int32 Selected=3,SurveyedCount=0;
 FString Nearby,BodyLabel,BodyInfo;
 TSet<FString> Surveyed,Collected;
 TMap<FString,int32> Inventory;
 void UpdateSurface(ASpaceTestExplorer* Player,const FVector2D& Move,float DeltaSeconds);
private:
 TSharedPtr<FJsonObject> Catalog;
 UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Planets;
 UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> AxialExtras;
 UPROPERTY() TArray<TObjectPtr<UHierarchicalInstancedStaticMeshComponent>> InstanceComponents;
 UPROPERTY() TObjectPtr<USceneComponent> ScooterRoot;
 UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun;
 UPROPERTY() TObjectPtr<USkyLightComponent> Skylight;
 UPROPERTY() TObjectPtr<UStaticMeshComponent> EarthClouds;
 UPROPERTY() TObjectPtr<UStaticMeshComponent> EarthGlow;
 UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> EarthMaterial;
 TMap<FString,TArray<UHierarchicalInstancedStaticMeshComponent*>> PickupMeshes;
 struct FBody {FString Id,Name,Info;double Radius=1,Distance=0,Eccentricity=0,Period=0,Inclination=0,Tilt=0,Sidereal=24;};
 TArray<FBody> Bodies;
 float Elapsed=0,DriveSpeed=0,SurfaceElapsed=0,StepClock=0; int32 StepVariant=0; FVector ScooterLocation;
 UPROPERTY() TObjectPtr<UAudioComponent> AmbientAudio;
 UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> WeatherMaterials;
 UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> WeatherFog;
 UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> RainParticles;
 UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> SnowParticles;
 float WeatherElapsed=0;
 void BuildWeather();
 void TickWeather(float Dt);
 void ApplyWeather();
 struct FAnimal {FString Kind;USceneComponent* Root=nullptr;TMap<FString,UStaticMeshComponent*> Parts;FVector Anchor=FVector::ZeroVector;int32 Index=0;float Scale=1;};
 TArray<FAnimal> Animals;
 void BuildWildlife();
 void TickWildlife(float Dt);
 void BuildAmbient(bool bSurface);
 void Footstep(ASpaceTestExplorer* Player,float Dt);
 UStaticMesh* Mesh(int32 Id) const;
 UMaterialInterface* Material(const FString& Name) const;
 UStaticMeshComponent* StaticPart(int32 MeshId,const FString& MaterialName,const FTransform& T,USceneComponent* Parent=nullptr,bool Collision=false);
 void BuildTerrain();
 void BuildModels();
 void BuildLighting();
 void BuildOrbit();
 void BuildOrbitLighting();
};

UCLASS()
class SPACETEST_API ASpaceTestController : public APlayerController {
 GENERATED_BODY()
public:
 ASpaceTestController();
 virtual void BeginPlay() override;
 virtual void PlayerTick(float DeltaSeconds) override;
 int32 Mode() const;
 UPROPERTY() TObjectPtr<ASpaceTestWorld> SpaceWorld;
 FVector2D Joystick=FVector2D::ZeroVector;
 bool bSprint=false;
private:
 bool bTouch[10]={}; FVector2D LastTouch[10]; int32 MoveFinger=-1,LookFinger=-1;FVector2D MoveOrigin;
 bool bLastMouse=false;FVector2D LastMouse;float LastPinch=0;
 void ActionAt(const FVector2D& Point,int32 W,int32 H);
};

UCLASS()
class SPACETEST_API ASpaceTestHUD : public AHUD {
 GENERATED_BODY()
public:
 virtual void DrawHUD() override;
};

UCLASS()
class SPACETEST_API ASpaceTestGameMode : public AGameModeBase {
 GENERATED_BODY()
public:
 ASpaceTestGameMode();
 virtual void StartPlay() override;
};
